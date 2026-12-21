import pytest


def test_health_returns_ok(client):
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_empty_product_list(client):
    response = client.get("/products")

    assert response.status_code == 200
    assert response.json() == []


def test_create_product_returns_created_product(client, admin_headers):
    response = client.post(
        "/products",
        headers=admin_headers,
        json={"name": "Widget", "price": "19.99", "stock": 2},
    )

    assert response.status_code == 201
    assert response.json()["id"] == 1
    assert response.json()["price"] == "19.99"


@pytest.mark.parametrize("headers", [{}, {"X-Admin-Key": "wrong-key"}])
def test_create_product_requires_admin_key(client, headers):
    response = client.post(
        "/products",
        headers=headers,
        json={"name": "Widget", "price": "19.99", "stock": 2},
    )

    assert response.status_code == 401


def test_create_product_rejects_invalid_data(client, admin_headers):
    response = client.post(
        "/products",
        headers=admin_headers,
        json={"name": "Widget", "price": "0", "stock": 2},
    )

    assert response.status_code == 422


def test_get_existing_product(client, admin_headers):
    created = client.post(
        "/products",
        headers=admin_headers,
        json={"name": "Widget", "price": "19.99", "stock": 2},
    ).json()

    response = client.get("/products/{}".format(created["id"]))

    assert response.status_code == 200
    assert response.json() == created


def test_get_unknown_product_returns_404(client):
    response = client.get("/products/99")

    assert response.status_code == 404
    assert response.json() == {"detail": "Product not found"}
