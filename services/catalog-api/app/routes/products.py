from fastapi import APIRouter, Depends, HTTPException, status

from app.cache import ProductListCache
from app.dependencies import get_product_list_cache, get_store
from app.schemas import Product, ProductCreate
from app.security import require_admin
from app.store import ProductStore

router = APIRouter(prefix="/products", tags=["products"])


@router.get("", response_model=list[Product])
def list_products(
    store: ProductStore = Depends(get_store),
    cache: ProductListCache = Depends(get_product_list_cache),
) -> list[Product]:
    cached = cache.get()
    if cached is not None:
        return cached
    products = store.list_all()
    cache.put(products)
    return products


@router.get("/{product_id}", response_model=Product)
def get_product(product_id: int, store: ProductStore = Depends(get_store)) -> Product:
    product = store.get(product_id)
    if product is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found")
    return product


@router.post(
    "",
    response_model=Product,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_admin)],
)
def create_product(
    data: ProductCreate,
    store: ProductStore = Depends(get_store),
    cache: ProductListCache = Depends(get_product_list_cache),
) -> Product:
    product = store.create(data)
    cache.invalidate()
    return product
