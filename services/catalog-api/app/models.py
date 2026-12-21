from decimal import Decimal

from sqlalchemy import Integer, Numeric, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base
from app.schemas import MAX_PRICE_DIGITS, PRICE_DECIMAL_PLACES


class ProductRecord(Base):
    __tablename__ = "products"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    price: Mapped[Decimal] = mapped_column(Numeric(MAX_PRICE_DIGITS, PRICE_DECIMAL_PLACES), nullable=False)
    stock: Mapped[int] = mapped_column(Integer, nullable=False)
