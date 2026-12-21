from typing import Dict, List, Optional, Protocol

from sqlalchemy import Engine, select
from sqlalchemy.orm import Session

from app.models import ProductRecord
from app.schemas import Product, ProductCreate, ReservationItem, ReservedItem


class ProductNotFoundError(Exception):
    def __init__(self, product_id: int) -> None:
        super().__init__(f"Product {product_id} not found")
        self.product_id = product_id


class InsufficientStockError(Exception):
    def __init__(self, product_id: int, available: int, requested: int) -> None:
        super().__init__(
            f"Insufficient stock for product {product_id}: "
            f"{available} available, {requested} requested"
        )
        self.product_id = product_id
        self.available = available
        self.requested = requested


def merge_quantities(items: List[ReservationItem]) -> Dict[int, int]:
    """Adds up quantities when the same product appears on several lines."""
    quantities: Dict[int, int] = {}
    for item in items:
        quantities[item.product_id] = quantities.get(item.product_id, 0) + item.quantity
    return quantities


class InMemoryProductStore:
    def __init__(self) -> None:
        self._products: Dict[int, Product] = {}
        self._next_id = 1

    def list(self) -> List[Product]:
        return list(self._products.values())

    def get(self, product_id: int) -> Optional[Product]:
        return self._products.get(product_id)

    def create(self, data: ProductCreate) -> Product:
        product = Product(id=self._next_id, **data.model_dump())
        self._products[self._next_id] = product
        self._next_id += 1
        return product

    def reserve(self, items: List[ReservationItem]) -> List[ReservedItem]:
        quantities = merge_quantities(items)
        # Check every line before changing anything: all or nothing.
        for product_id, quantity in quantities.items():
            product = self._products.get(product_id)
            if product is None:
                raise ProductNotFoundError(product_id)
            if product.stock < quantity:
                raise InsufficientStockError(product_id, product.stock, quantity)
        reserved = []
        for product_id, quantity in quantities.items():
            product = self._products[product_id]
            self._products[product_id] = product.model_copy(
                update={"stock": product.stock - quantity}
            )
            reserved.append(
                ReservedItem(product_id=product_id, quantity=quantity, unit_price=product.price)
            )
        return reserved


class ProductStore(Protocol):
    def list(self) -> List[Product]: ...

    def get(self, product_id: int) -> Optional[Product]: ...

    def create(self, data: ProductCreate) -> Product: ...

    def reserve(self, items: List[ReservationItem]) -> List[ReservedItem]: ...


class PostgresProductStore:
    def __init__(self, engine: Engine) -> None:
        self._engine = engine

    def list(self) -> List[Product]:
        with Session(self._engine) as session:
            records = session.scalars(
                select(ProductRecord).order_by(ProductRecord.id)
            ).all()
            return [self._to_product(record) for record in records]

    def get(self, product_id: int) -> Optional[Product]:
        with Session(self._engine) as session:
            record = session.get(ProductRecord, product_id)
            return None if record is None else self._to_product(record)

    def create(self, data: ProductCreate) -> Product:
        with Session(self._engine) as session:
            record = ProductRecord(**data.model_dump())
            session.add(record)
            session.commit()
            session.refresh(record)
            return self._to_product(record)

    def reserve(self, items: List[ReservationItem]) -> List[ReservedItem]:
        """Decrements stock for every line in one transaction, or for none of them.

        SELECT ... FOR UPDATE locks the product rows until the commit, so two orders
        for the last item cannot both succeed. Rows are locked in id order to avoid
        deadlocks between concurrent reservations.
        """
        quantities = merge_quantities(items)
        with Session(self._engine) as session, session.begin():
            records = session.scalars(
                select(ProductRecord)
                .where(ProductRecord.id.in_(quantities))
                .order_by(ProductRecord.id)
                .with_for_update()
            ).all()
            by_id = {record.id: record for record in records}
            for product_id, quantity in quantities.items():
                record = by_id.get(product_id)
                if record is None:
                    raise ProductNotFoundError(product_id)
                if record.stock < quantity:
                    raise InsufficientStockError(product_id, record.stock, quantity)
            reserved = []
            for product_id, quantity in quantities.items():
                record = by_id[product_id]
                record.stock -= quantity
                reserved.append(
                    ReservedItem(product_id=product_id, quantity=quantity, unit_price=record.price)
                )
            return reserved

    @staticmethod
    def _to_product(record: ProductRecord) -> Product:
        return Product(
            id=record.id,
            name=record.name,
            description=record.description,
            price=record.price,
            stock=record.stock,
        )
