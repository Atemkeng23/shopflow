from contextlib import asynccontextmanager
import logging
import os
import secrets
from typing import AsyncIterator, Optional

import redis
from fastapi import Depends, FastAPI, Header, HTTPException, Request, status
from pydantic import TypeAdapter
from redis import Redis

from app.cache import create_redis_client
from app.db import Base, create_database_engine
from app.schemas import Product, ProductCreate
from app.store import PostgresProductStore, ProductStore


PRODUCTS_CACHE_KEY = "products:all"
PRODUCTS_CACHE_TTL_SECONDS = 60
logger = logging.getLogger(__name__)
product_list_adapter = TypeAdapter(list[Product])


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    engine = create_database_engine(os.environ["DATABASE_URL"])
    app.state.engine = engine
    app.state.cache = None
    cache: Redis | None = None
    try:
        if os.environ.get("REDIS_URL"):
            cache = create_redis_client()
            app.state.cache = cache
        Base.metadata.create_all(bind=engine)
        yield
    finally:
        if cache is not None:
            cache.close()
        engine.dispose()


def get_store(request: Request) -> ProductStore:
    return PostgresProductStore(request.app.state.engine)


def get_cache(request: Request) -> Redis | None:
    return getattr(request.app.state, "cache", None)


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


app = FastAPI(title="catalog-api", version="0.1.0", lifespan=lifespan)


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}


@app.get("/products", response_model=list[Product])
def list_products(
    store: ProductStore = Depends(get_store),
    cache: Redis | None = Depends(get_cache),
) -> list[Product]:
    if cache is not None:
        try:
            cached_products = cache.get(PRODUCTS_CACHE_KEY)
        except redis.RedisError:
            logger.warning(
                "Redis cache read failed; falling back to PostgreSQL",
                exc_info=True,
            )
            return store.list()

        if cached_products is not None:
            return product_list_adapter.validate_json(cached_products)

    products = store.list()
    if cache is not None:
        try:
            cache.set(
                PRODUCTS_CACHE_KEY,
                product_list_adapter.dump_json(products),
                ex=PRODUCTS_CACHE_TTL_SECONDS,
            )
        except redis.RedisError:
            logger.warning("Redis cache write failed", exc_info=True)
    return products


@app.get("/products/{product_id}", response_model=Product)
def get_product(
    product_id: int,
    store: ProductStore = Depends(get_store),
) -> Product:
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
def create_product(
    data: ProductCreate,
    store: ProductStore = Depends(get_store),
    cache: Redis | None = Depends(get_cache),
) -> Product:
    product = store.create(data)
    if cache is not None:
        try:
            cache.delete(PRODUCTS_CACHE_KEY)
        except redis.RedisError:
            logger.warning("Redis cache invalidation failed", exc_info=True)
    return product
