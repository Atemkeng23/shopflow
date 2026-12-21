import pytest
from pydantic import ValidationError

from app.schemas import ProductCreate


@pytest.mark.parametrize(
    "data",
    [
        {"name": "Product", "price": 0, "stock": 0},
        {"name": "Product", "price": -1, "stock": 0},
        {"name": "Product", "price": "9.999", "stock": 0},
        {"name": "Product", "price": "9.99", "stock": -1},
        {"name": "   ", "price": "9.99", "stock": 0},
    ],
)
def test_invalid_product_data_is_rejected(data):
    with pytest.raises(ValidationError):
        ProductCreate.model_validate(data)


def test_product_name_is_trimmed():
    product = ProductCreate.model_validate(
        {"name": "  Widget  ", "price": "9.99", "stock": 0}
    )

    assert product.name == "Widget"
