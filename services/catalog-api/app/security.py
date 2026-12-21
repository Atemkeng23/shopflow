"""API-key checks used as FastAPI dependencies."""

import secrets

from fastapi import Header, HTTPException, status

from app import config


def _require_key(provided: str | None, expected: str | None, error_detail: str) -> None:
    """Fails closed: if the expected key is not configured, every request is rejected.

    compare_digest takes the same time whatever the input, so the key cannot be guessed
    character by character from response times (timing attack).
    """
    if (
        provided is None
        or expected is None
        or not secrets.compare_digest(provided.encode(), expected.encode())
    ):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=error_detail)


def require_admin(admin_key: str | None = Header(default=None, alias="X-Admin-Key")) -> None:
    _require_key(admin_key, config.admin_api_key(), "Invalid or missing admin API key")


def require_internal(internal_key: str | None = Header(default=None, alias="X-Internal-Key")) -> None:
    """Service-to-service calls (orders-api). Separate from the admin key on purpose."""
    _require_key(internal_key, config.internal_api_key(), "Invalid or missing internal API key")
