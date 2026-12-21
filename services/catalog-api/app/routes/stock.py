from fastapi import APIRouter, Depends, HTTPException, status

from app.cache import ProductListCache
from app.dependencies import get_product_list_cache, get_store
from app.errors import InsufficientStockError, ProductNotFoundError
from app.schemas import ReservationRequest, ReservedItem
from app.security import require_internal
from app.store import ProductStore

router = APIRouter(prefix="/stock", tags=["stock"], dependencies=[Depends(require_internal)])


@router.post("/reservations", response_model=list[ReservedItem])
def reserve_stock(
    request: ReservationRequest,
    store: ProductStore = Depends(get_store),
    cache: ProductListCache = Depends(get_product_list_cache),
) -> list[ReservedItem]:
    """Checks and decrements stock for all items atomically; returns current prices."""
    try:
        reserved = store.reserve(request.items)
    except ProductNotFoundError as error:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(error)) from error
    except InsufficientStockError as error:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(error)) from error
    cache.invalidate()  # stock is part of the cached product list
    return reserved
