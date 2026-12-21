"""Product storage. Two implementations of the same ProductStore contract:
PostgreSQL in production, in-memory for fast tests.
"""

from collections.abc import Iterable, Mapping
from decimal import Decimal
from typing import Protocol

from sqlalchemy import Engine, select
from sqlalchemy.orm import Session

from app.errors import InsufficientStockError, ProductNotFoundError
from app.models import ProductRecord
from app.schemas import Product, ProductCreate, ReservationItem, ReservedItem


class ProductStore(Protocol):
    def list_all(self) -> list[Product]: ...

    def get(self, product_id: int) -> Product | None: ...

    def create(self, data: ProductCreate) -> Product: ...

    def reserve(self, items: list[ReservationItem]) -> list[ReservedItem]: ...


# ---------- Reservation rules, shared by both stores ----------


def total_quantity_per_product(items: Iterable[ReservationItem]) -> dict[int, int]:
    """Adds up quantities when the same product appears on several lines."""
    quantities: dict[int, int] = {}
    for item in items:
        quantities[item.product_id] = quantities.get(item.product_id, 0) + item.quantity
    return quantities


def ensure_available(requested: Mapping[int, int], stock_by_product: Mapping[int, int]) -> None:
    """Checks every line before anything changes, so a reservation is all or nothing."""
    for product_id, quantity in requested.items():
        if product_id not in stock_by_product:
            raise ProductNotFoundError(product_id)
        if stock_by_product[product_id] < quantity:
            raise InsufficientStockError(product_id, stock_by_product[product_id], quantity)


def reserved_item(product_id: int, quantity: int, unit_price: Decimal) -> ReservedItem:
    return ReservedItem(product_id=product_id, quantity=quantity, unit_price=unit_price)


# ---------- In-memory store (tests) ----------


class InMemoryProductStore:
    def __init__(self) -> None:
        self._products: dict[int, Product] = {}
        self._next_id = 1

    def list_all(self) -> list[Product]:
        return list(self._products.values())

    def get(self, product_id: int) -> Product | None:
        return self._products.get(product_id)

    def create(self, data: ProductCreate) -> Product:
        product = Product(id=self._next_id, **data.model_dump())
        self._products[product.id] = product
        self._next_id += 1
        return product

    def reserve(self, items: list[ReservationItem]) -> list[ReservedItem]:
        requested = total_quantity_per_product(items)
        ensure_available(requested, {pid: p.stock for pid, p in self._products.items()})
        reserved = []
        for product_id, quantity in requested.items():
            product = self._products[product_id]
            self._products[product_id] = product.model_copy(update={"stock": product.stock - quantity})
            reserved.append(reserved_item(product_id, quantity, product.price))
        return reserved


# ---------- PostgreSQL store ----------


class PostgresProductStore:
    def __init__(self, engine: Engine) -> None:
        self._engine = engine

    def list_all(self) -> list[Product]:
        with Session(self._engine) as session:
            records = session.scalars(select(ProductRecord).order_by(ProductRecord.id)).all()
            return [to_product(record) for record in records]

    def get(self, product_id: int) -> Product | None:
        with Session(self._engine) as session:
            record = session.get(ProductRecord, product_id)
            return None if record is None else to_product(record)

    def create(self, data: ProductCreate) -> Product:
        with Session(self._engine) as session:
            record = ProductRecord(**data.model_dump())
            session.add(record)
            session.commit()
            session.refresh(record)
            return to_product(record)

    def reserve(self, items: list[ReservationItem]) -> list[ReservedItem]:
        """Decrements stock for every line in one transaction, or for none of them.

        SELECT ... FOR UPDATE locks the product rows until the commit, so two orders
        for the last item cannot both succeed. Rows are locked in id order to avoid
        deadlocks between concurrent reservations.
        """
        requested = total_quantity_per_product(items)
        with Session(self._engine) as session, session.begin():
            records = session.scalars(
                select(ProductRecord)
                .where(ProductRecord.id.in_(requested))
                .order_by(ProductRecord.id)
                .with_for_update()
            ).all()
            by_id = {record.id: record for record in records}
            ensure_available(requested, {pid: record.stock for pid, record in by_id.items()})
            reserved = []
            for product_id, quantity in requested.items():
                record = by_id[product_id]
                record.stock -= quantity
                reserved.append(reserved_item(product_id, quantity, record.price))
            return reserved


def to_product(record: ProductRecord) -> Product:
    return Product(
        id=record.id,
        name=record.name,
        description=record.description,
        price=record.price,
        stock=record.stock,
    )
