import os
import secrets
from typing import Optional

from fastapi import Depends, FastAPI, Header, HTTPException, status

from app.schemas import Product, ProductCreate
from app.store import InMemoryProductStore


app = FastAPI(title="catalog-api", version="0.1.0")
store = InMemoryProductStore()


def require_admin(
    admin_key: Optional[str] = Header(default=None, alias="X-Admin-Key"),
) -> None:
    expected_key = os.environ.get("ADMIN_API_KEY")
    if (
        not admin_key
        or not expected_key
        or not secrets.compare_digest(
            admin_key.encode("utf-8"),
            expected_key.encode("utf-8"),
        )
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing admin API key",
        )


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}


@app.get("/products", response_model=list[Product])
def list_products() -> list[Product]:
    return store.list()


@app.get("/products/{product_id}", response_model=Product)
def get_product(product_id: int) -> Product:
    product = store.get(product_id)
    if product is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product not found",
        )
    return product


@app.post(
    "/products",
    response_model=Product,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_admin)],
)
def create_product(data: ProductCreate) -> Product:
    return store.create(data)
