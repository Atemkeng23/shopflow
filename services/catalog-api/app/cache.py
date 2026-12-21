"""Cache-aside for the product list.

The cache is an optimisation, never a dependency: every Redis failure is logged and
treated as a cache miss, so the API keeps answering from PostgreSQL.
"""

import logging

import redis
from pydantic import TypeAdapter
from redis import Redis

from app.schemas import Product

PRODUCTS_CACHE_KEY = "products:all"
PRODUCTS_CACHE_TTL_SECONDS = 60
# A cache that answers slower than this is worse than no cache.
REDIS_TIMEOUT_SECONDS = 0.5

logger = logging.getLogger(__name__)
_product_list = TypeAdapter(list[Product])


def create_redis_client(url: str) -> Redis:
    return Redis.from_url(
        url,
        socket_connect_timeout=REDIS_TIMEOUT_SECONDS,
        socket_timeout=REDIS_TIMEOUT_SECONDS,
    )


class ProductListCache:
    """Wraps an optional Redis client. With no client, every call is a miss or a no-op."""

    def __init__(self, client: Redis | None) -> None:
        self._client = client

    def get(self) -> list[Product] | None:
        if self._client is None:
            return None
        try:
            cached = self._client.get(PRODUCTS_CACHE_KEY)
        except redis.RedisError:
            logger.warning("Redis cache read failed; falling back to PostgreSQL", exc_info=True)
            return None
        return None if cached is None else _product_list.validate_json(cached)

    def put(self, products: list[Product]) -> None:
        if self._client is None:
            return
        try:
            self._client.set(
                PRODUCTS_CACHE_KEY,
                _product_list.dump_json(products),
                ex=PRODUCTS_CACHE_TTL_SECONDS,
            )
        except redis.RedisError:
            logger.warning("Redis cache write failed", exc_info=True)

    def invalidate(self) -> None:
        if self._client is None:
            return
        try:
            self._client.delete(PRODUCTS_CACHE_KEY)
        except redis.RedisError:
            logger.warning("Redis cache invalidation failed", exc_info=True)
