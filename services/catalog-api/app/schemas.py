from decimal import Decimal
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class ProductCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: str = Field(min_length=1)
    description: Optional[str] = None
    price: Decimal = Field(gt=0, max_digits=10, decimal_places=2)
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
