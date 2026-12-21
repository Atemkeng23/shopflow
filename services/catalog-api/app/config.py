"""All environment configuration in one place.

Values are read at call time (not at import), so the module can be imported without
any environment and tests can change a variable with monkeypatch.
"""

import os


def database_url() -> str:
    return os.environ["DATABASE_URL"]


def redis_url() -> str | None:
    """Optional: without it the API runs without a cache."""
    return os.environ.get("REDIS_URL") or None


def admin_api_key() -> str | None:
    return os.environ.get("ADMIN_API_KEY") or None


def internal_api_key() -> str | None:
    return os.environ.get("INTERNAL_API_KEY") or None
