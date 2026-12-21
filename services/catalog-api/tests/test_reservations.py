import pytest

from app.cache import PRODUCTS_CACHE_KEY
from app.dependencies import get_cache, get_store
from app.main import app
from app.schemas import ProductCreate
from app.store import InMemoryProductStore

from tests.test_cache import FakeRedis


@pytest.fixture
def store():
    store = InMemoryProductStore()
    store.create(ProductCreate(name="Mug", price="12.50", stock=5))
    store.create(ProductCreate(name="Tee", price="20.00", stock=1))
    return store


@pytest.fixture
def internal_headers(monkeypatch):
    monkeypatch.setenv("INTERNAL_API_KEY", "internal-test-key")
    return {"X-Internal-Key": "internal-test-key"}


@pytest.fixture
def reserve(client, store):
    app.dependency_overrides[get_store] = lambda: store

    def _reserve(items, headers):
        return client.post("/stock/reservations", headers=headers, json={"items": items})

    return _reserve


def test_reservation_decrements_stock_and_returns_prices(reserve, store, internal_headers):
    response = reserve([{"product_id": 1, "quantity": 2}], internal_headers)

    assert response.status_code == 200
    assert response.json() == [{"product_id": 1, "quantity": 2, "unit_price": "12.50"}]
    assert store.get(1).stock == 3


def test_same_product_on_two_lines_is_merged(reserve, store, internal_headers):
    response = reserve(
        [{"product_id": 1, "quantity": 2}, {"product_id": 1, "quantity": 1}],
        internal_headers,
    )

    assert response.status_code == 200
    assert response.json()[0]["quantity"] == 3
    assert store.get(1).stock == 2


def test_insufficient_stock_returns_409_and_changes_nothing(reserve, store, internal_headers):
    response = reserve(
        [{"product_id": 1, "quantity": 1}, {"product_id": 2, "quantity": 2}],
        internal_headers,
    )

    assert response.status_code == 409
    assert "product 2" in response.json()["detail"]
    assert store.get(1).stock == 5  # all or nothing: the valid line was not applied
    assert store.get(2).stock == 1


def test_unknown_product_returns_404(reserve, internal_headers):
    response = reserve([{"product_id": 99, "quantity": 1}], internal_headers)

    assert response.status_code == 404
    assert response.json()["detail"] == "Product 99 not found"


@pytest.mark.parametrize(
    "items",
    [[], [{"product_id": 1, "quantity": 0}], [{"product_id": 0, "quantity": 1}]],
)
def test_invalid_reservation_returns_422(reserve, internal_headers, items):
    assert reserve(items, internal_headers).status_code == 422


@pytest.mark.parametrize(
    "headers",
    [{}, {"X-Internal-Key": "wrong"}, {"X-Admin-Key": "internal-test-key"}],
)
def test_reservation_requires_internal_key(reserve, internal_headers, headers):
    response = reserve([{"product_id": 1, "quantity": 1}], headers)

    assert response.status_code == 401


def test_reservation_invalidates_product_list_cache(reserve, internal_headers):
    cache = FakeRedis()
    cache.set(PRODUCTS_CACHE_KEY, b"[]", ex=60)
    app.dependency_overrides[get_cache] = lambda: cache

    response = reserve([{"product_id": 1, "quantity": 1}], internal_headers)

    assert response.status_code == 200
    assert PRODUCTS_CACHE_KEY not in cache.data
