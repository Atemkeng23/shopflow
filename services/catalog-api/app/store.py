from typing import Dict, List, Optional, Protocol

from sqlalchemy import Engine, select
from sqlalchemy.orm import Session

from app.models import ProductRecord
from app.schemas import Product, ProductCreate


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


class ProductStore(Protocol):
    def list(self) -> List[Product]: ...

    def get(self, product_id: int) -> Optional[Product]: ...

    def create(self, data: ProductCreate) -> Product: ...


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

    @staticmethod
    def _to_product(record: ProductRecord) -> Product:
        return Product(
            id=record.id,
            name=record.name,
            description=record.description,
            price=record.price,
            stock=record.stock,
        )
