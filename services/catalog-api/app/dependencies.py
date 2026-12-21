"""FastAPI dependencies. Tests replace get_store and get_cache with app.dependency_overrides."""

from fastapi import Depends, Request
from redis import Redis

from app.cache import ProductListCache
from app.store import PostgresProductStore, ProductStore


def get_store(request: Request) -> ProductStore:
    return PostgresProductStore(request.app.state.engine)


def get_cache(request: Request) -> Redis | None:
    return getattr(request.app.state, "cache", None)


def get_product_list_cache(client: Redis | None = Depends(get_cache)) -> ProductListCache:
    return ProductListCache(client)
