import json
from unittest.mock import MagicMock

import redis
from pydantic import TypeAdapter

from app.cache import PRODUCTS_CACHE_KEY
from app.dependencies import get_cache, get_store
from app.main import app
from app.schemas import Product, ProductCreate
from app.store import InMemoryProductStore


class FakeRedis:
    def __init__(self):
        self.data = {}
        self.ttl = {}

    def get(self, key):
        return self.data.get(key)

    def set(self, key, value, ex):
        self.data[key] = value
        self.ttl[key] = ex

    def delete(self, key):
        self.data.pop(key, None)
        self.ttl.pop(key, None)


class BrokenRedis:
    def get(self, key):
        raise redis.RedisError("Redis unavailable")

    def set(self, key, value, ex):
        raise redis.RedisError("Redis unavailable")

    def delete(self, key):
        raise redis.RedisError("Redis unavailable")


def set_cache_dependencies(store, cache):
    app.dependency_overrides[get_store] = lambda: store
    app.dependency_overrides[get_cache] = lambda: cache


def test_cache_miss_reads_store_and_populates_cache(client):
    store = MagicMock(wraps=InMemoryProductStore())
    cache = FakeRedis()
    set_cache_dependencies(store, cache)

    response = client.get("/products")

    assert response.status_code == 200
    assert response.json() == []
    store.list_all.assert_called_once_with()
    assert json.loads(cache.data[PRODUCTS_CACHE_KEY]) == []
    assert cache.ttl[PRODUCTS_CACHE_KEY] == 60


def test_cache_hit_does_not_read_store(client):
    store = MagicMock(wraps=InMemoryProductStore())
    cache = FakeRedis()
    product = Product(
        id=1,
        name="Widget",
        price="19.99",
        stock=2,
    )
    cache.set(
        PRODUCTS_CACHE_KEY,
        TypeAdapter(list[Product]).dump_json([product]),
        ex=60,
    )
    set_cache_dependencies(store, cache)

    response = client.get("/products")

    assert response.status_code == 200
    assert response.json()[0]["name"] == "Widget"
    store.list_all.assert_not_called()


def test_post_invalidates_product_list_cache(client, admin_headers):
    store = InMemoryProductStore()
    cache = FakeRedis()
    cache.set(PRODUCTS_CACHE_KEY, b"[]", ex=60)
    set_cache_dependencies(store, cache)

    response = client.post(
        "/products",
        headers=admin_headers,
        json={"name": "Widget", "price": "19.99", "stock": 2},
    )

    assert response.status_code == 201
    assert PRODUCTS_CACHE_KEY not in cache.data


def test_redis_error_still_returns_products(client):
    store = InMemoryProductStore()
    store.create(ProductCreate(name="Widget", price="19.99", stock=2))
    set_cache_dependencies(store, BrokenRedis())

    response = client.get("/products")

    assert response.status_code == 200
    assert response.json()[0]["name"] == "Widget"
