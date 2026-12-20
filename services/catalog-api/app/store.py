from typing import Dict, List, Optional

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
