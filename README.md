# ShopFlow

Microservices e-commerce demo: FastAPI catalog, Spring Boot orders, PostgreSQL, Redis.
Built step by step to practice DevOps (Docker, CI/CD, AWS, Terraform, Ansible, Kubernetes, monitoring).

## Repository layout

- `services/` — catalog-api, orders-api, web
- `infra/` — Terraform and Ansible
- `k8s/` — Kubernetes manifests and Helm chart
- `docs/` — architecture and project docs ([clean code conventions](docs/clean-code.md))

## Run it locally

Until the Docker images exist (step 7), the APIs run on the host and PostgreSQL, Redis and nginx run in Docker.

```bash
# 1. Databases, cache and nginx (front on http://localhost:8088)
docker compose -f compose.dev.yaml up -d

# 2. catalog-api on :8000 (from services/catalog-api, venv activated)
DATABASE_URL=postgresql+psycopg://catalog:catalog@localhost:5432/catalog_db \
REDIS_URL=redis://localhost:6379/0 ADMIN_API_KEY=dev-admin INTERNAL_API_KEY=dev-internal \
uvicorn app.main:app --host 0.0.0.0 --port 8000

# 3. orders-api on :8080 (from services/orders-api, Java 25)
CATALOG_INTERNAL_KEY=dev-internal ./mvnw spring-boot:run
```

`INTERNAL_API_KEY` (catalog-api) and `CATALOG_INTERNAL_KEY` (orders-api) must have the same value.
nginx routes `/api/catalog/*` to catalog-api, `/api/orders*` to orders-api, and blocks `/api/catalog/stock/*` (internal only).

## Tests

| Scope | Command | Count |
|---|---|---|
| catalog-api | `cd services/catalog-api && pytest` | 29 |
| orders-api | `cd services/orders-api && ./mvnw test` (Docker needed for Testcontainers) | 35 |
| Front (cart model, money) | `cd services/web && npm test` (Node's built-in runner, no dependency) | 15 |
| End-to-end (browser) | `cd tests/e2e && npm ci && npx playwright install chromium && npm run typecheck && E2E_ADMIN_KEY=dev-admin npx playwright test` | 7 |

The end-to-end tests drive a real Chromium through nginx: browse, product details, cart (quantities, exact total, remove, survives reload), order confirmation, stock decrease, "My orders", out-of-stock conflict, and an XSS check.

They follow the **Page Object Model**: `tests/e2e/pages/` holds one class per page or component (`ShopPage`, `ProductCard`, `ProductDialog`, `CartPanel`, `OrdersPanel`) and is the only place that knows selectors; specs only speak in business terms (`shop.product(name).addToCart(2)`, `shop.cart.placeOrder()`). Playwright fixtures (`fixtures.ts`) inject `shop` and `api` into every test, and test data is created through the APIs (`api/ShopApi.ts`), never through the UI. `npm run typecheck` runs `tsc`, because Playwright executes TypeScript without checking types. They create their own uniquely named products, so they never depend on existing data, but they do leave them in the database: run them against a disposable stack.

## Run it locally

Until the Docker images exist (step 7), the APIs run on the host and PostgreSQL, Redis and nginx run in Docker.

```bash
# 1. Databases, cache and nginx (front on http://localhost:8088)
docker compose -f compose.dev.yaml up -d

# 2. catalog-api on :8000 (from services/catalog-api, venv activated)
DATABASE_URL=postgresql+psycopg://catalog:catalog@localhost:5432/catalog_db \
REDIS_URL=redis://localhost:6379/0 ADMIN_API_KEY=dev-admin INTERNAL_API_KEY=dev-internal \
uvicorn app.main:app --host 0.0.0.0 --port 8000

# 3. orders-api on :8080 (from services/orders-api, Java 25)
CATALOG_INTERNAL_KEY=dev-internal ./mvnw spring-boot:run
```

`INTERNAL_API_KEY` (catalog-api) and `CATALOG_INTERNAL_KEY` (orders-api) must have the same value.
nginx routes `/api/catalog/*` to catalog-api, `/api/orders*` to orders-api, and blocks `/api/catalog/stock/*` (internal only).

## Tests

| Scope | Command | Count |
|---|---|---|
| catalog-api | `cd services/catalog-api && pytest` | 29 |
| orders-api | `cd services/orders-api && ./mvnw test` (Docker needed for Testcontainers) | 35 |
| End-to-end (browser) | `cd tests/e2e && npm ci && npx playwright install chromium && npm run typecheck && E2E_ADMIN_KEY=dev-admin npx playwright test` | 7 |

The end-to-end tests drive a real Chromium through nginx: browse, product details, cart (quantities, exact total, remove, survives reload), order confirmation, stock decrease, "My orders", out-of-stock conflict, and an XSS check.

They follow the **Page Object Model**: `tests/e2e/pages/` holds one class per page or component (`ShopPage`, `ProductCard`, `ProductDialog`, `CartPanel`, `OrdersPanel`) and is the only place that knows selectors; specs only speak in business terms (`shop.product(name).addToCart(2)`, `shop.cart.placeOrder()`). Playwright fixtures (`fixtures.ts`) inject `shop` and `api` into every test, and test data is created through the APIs (`api/ShopApi.ts`), never through the UI. `npm run typecheck` runs `tsc`, because Playwright executes TypeScript without checking types. They create their own uniquely named products, so they never depend on existing data, but they do leave them in the database: run them against a disposable stack.

## Problems I ran into

| Problem | Cause | Fix |
|---|---|---|
| PostgreSQL 18 container lost data / ignored the volume | Since PostgreSQL 18 the image stores data in a versioned sub-folder; tutorials still mount `/var/lib/postgresql/data` | Mount the volume on `/var/lib/postgresql` |
| `REVOKE CONNECT` did not stop the catalog user from opening `orders_db` | The user created by `POSTGRES_USER` is a superuser, and superusers ignore privileges | Separate admin user (`postgres`) from non-superuser application roles created by init scripts in `infra/postgres/init` |
| Init script silently skipped | The file had no `.sql` extension; the entrypoint only runs `.sql`, `.sql.gz` and `.sh` | Rename to `00-catalog-db.sql`; read `docker compose logs postgres` first when a container exits |
| `LF will be replaced by CRLF` warnings, risk of `bad interpreter: /bin/sh^M` in containers | Windows line endings with `core.autocrlf=true` | Repo-wide `.gitattributes`: LF everywhere, CRLF only for `.cmd`/`.bat`/`.ps1` |
| `UnsupportedClassVersionError` (class file 69 vs 66) when running Maven | A user-level `JAVA_HOME` still pointed to JDK 22 while the project targets Java 25 | Point `JAVA_HOME` to JDK 25, open a new terminal, `mvnw clean test` |
| A hung catalog-api made orders return 500 instead of 503 | A read timeout while extracting the response body surfaces as a plain `RestClientException`, not `ResourceAccessException` | Catch `RestClientException` in `CatalogClient`; verified with a socket that accepts connections and never answers |
| End-to-end suite took 39 s for 6 short tests | 6 parallel Chromium workers fighting for CPU with the JVM, plus `localhost` trying IPv6 (`::1`) before IPv4 | Cap workers (3 locally, 2 in CI) and default to `127.0.0.1`: 3.6 s |
| FastAPI `TestClient` deprecation warning | Starlette moved its test client to `httpx2` | Use `httpx2` in `requirements-dev.txt`; run pytest with `-W error::DeprecationWarning` |
