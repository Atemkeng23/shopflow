import pytest
from fastapi.testclient import TestClient

from app.dependencies import get_cache, get_store
from app.main import app
from app.store import InMemoryProductStore


@pytest.fixture
def client():
    store = InMemoryProductStore()
    app.dependency_overrides[get_store] = lambda: store
    app.dependency_overrides[get_cache] = lambda: None
    yield TestClient(app)
    app.dependency_overrides.clear()


@pytest.fixture
def admin_headers(monkeypatch):
    monkeypatch.setenv("ADMIN_API_KEY", "test-key")
    return {"X-Admin-Key": "test-key"}
