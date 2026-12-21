"""API contracts (Pydantic). Validation rules live here, so invalid input never reaches a store."""

from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field

MAX_PRICE_DIGITS = 10
PRICE_DECIMAL_PLACES = 2


class ProductCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: str = Field(min_length=1)
    description: str | None = None
    price: Decimal = Field(gt=0, max_digits=MAX_PRICE_DIGITS, decimal_places=PRICE_DECIMAL_PLACES)
    stock: int = Field(ge=0)


class Product(ProductCreate):
    id: int


class ReservationItem(BaseModel):
    product_id: int = Field(gt=0)
    quantity: int = Field(ge=1)


class ReservationRequest(BaseModel):
    items: list[ReservationItem] = Field(min_length=1)


class ReservedItem(BaseModel):
    product_id: int
    quantity: int
    unit_price: Decimal
