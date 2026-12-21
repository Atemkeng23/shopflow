"""Application wiring only: resources at startup, routers. No business logic here."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app import config
from app.cache import create_redis_client
from app.db import Base, create_database_engine
from app.routes import products, stock


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    engine = create_database_engine(config.database_url())
    redis_url = config.redis_url()
    cache = create_redis_client(redis_url) if redis_url else None
    app.state.engine = engine
    app.state.cache = cache
    try:
        Base.metadata.create_all(bind=engine)
        yield
    finally:
        if cache is not None:
            cache.close()
        engine.dispose()


app = FastAPI(title="catalog-api", version="0.1.0", lifespan=lifespan)
app.include_router(products.router)
app.include_router(stock.router)


@app.get("/health", tags=["health"])
def health() -> dict[str, str]:
    return {"status": "ok"}
