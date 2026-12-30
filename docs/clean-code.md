# Clean code conventions

Every change in ShopFlow follows these rules. Reviewers check them, and step 6 adds linters and
pre-commit hooks that enforce the mechanical ones automatically.

## Principles

| Principle | In practice here |
|---|---|
| **Single responsibility** | One module, one reason to change. `catalog-api/app/main.py` only wires the app; routes, cache, security, config and storage each have their own module. The front separates the model (`cart.js`), HTTP (`api.js`), rendering (`views/`) and orchestration (`main.js`). |
| **Intention-revealing names** | `ensure_available`, `total_quantity_per_product`, `ProductListCache.invalidate`, `orderFailureMessage`. No `data`, `tmp`, `helper`. A name never hides a builtin (`store.list()` became `list_all()` because it shadowed Python's `list`). |
| **No duplication** | Rules shared by two implementations live once: both product stores call the same `ensure_available`; both API keys go through one `_require_key`. |
| **No magic values** | Named constants: `PRODUCTS_CACHE_TTL_SECONDS`, `REDIS_TIMEOUT_SECONDS`, `LOW_STOCK_THRESHOLD`, `CatalogClient.RESERVATIONS_PATH`, `HttpStatus.CONFLICT`. Tests reuse the same constants instead of copying strings. |
| **Small functions, one level of abstraction** | A route reads like the use case (`cached = cache.get()` → `store.list_all()` → `cache.put()`); the details (Redis errors, JSON) are one level down. |
| **Dependencies point inwards** | Domain code does not know HTTP or the DOM: `Cart` has no `document`, stores raise domain errors (`ProductNotFoundError`) that only the routes translate into status codes. |
| **Configuration from the environment** | Read in one place (`config.py`, `CatalogProperties`), never hard-coded, never a default for secrets. |
| **Fail explicitly** | Validate at the edge (Pydantic, Bean Validation), fail closed on missing keys, timeouts on every network call, errors logged with context and shown to users without internals. |
| **Comments explain why, not what** | `# Rows are locked in id order to avoid deadlocks`, not `# loop over rows`. |

## Per language

- **Python**: modern typing (`list[int]`, `X | None`), `Protocol` for contracts, dependencies injected with FastAPI `Depends` so tests swap them.
- **Java**: constructor injection, records for DTOs, entities protect their invariants (`Order.addLine` keeps the total in sync, `getLines()` is read-only), entities never leave the service layer.
- **JavaScript**: ES modules, no globals, `textContent` only (never `innerHTML` with data), money in integer cents, private fields (`#quantities`) for model state.
- **Tests**: the name states the behaviour (`noOrderIsSavedWhenStockIsInsufficient`); arrange / act / assert; E2E tests use the **Page Object Model** (`tests/e2e/pages`), so selectors live in one place.

## Refactoring rule

A refactor changes structure, never behaviour. It is proven by running every suite before and after:
29 catalog-api tests, 35 orders-api tests, 15 front unit tests and 7 end-to-end tests.
