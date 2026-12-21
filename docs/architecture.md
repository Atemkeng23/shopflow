# ShopFlow architecture

## Overview

```mermaid
flowchart LR
    user([Browser])

    subgraph edge[Edge]
        nginx[nginx<br/>static front + reverse proxy]
    end

    subgraph services[Services]
        catalog[catalog-api<br/>FastAPI · Python]
        orders[orders-api<br/>Spring Boot · Java]
    end

    subgraph data[Data]
        redis[(Redis<br/>catalog cache)]
        pg[(PostgreSQL<br/>catalog_db · orders_db)]
    end

    user -- "HTTP :80" --> nginx
    nginx -- "/api/catalog/*" --> catalog
    nginx -- "/api/orders/*" --> orders
    orders -- "POST /stock/reservations<br/>stock check + prices" --> catalog
    catalog -- "cache product list" --> redis
    catalog -- "catalog_db" --> pg
    orders -- "orders_db" --> pg
```

## Why each arrow exists

| From → To | Why |
|---|---|
| Browser → nginx | Single public entry point. nginx serves the HTML/JS front and is the only component exposed to the internet. |
| nginx → catalog-api (`/api/catalog/*`) | Path-based routing: the browser talks to one origin, so no CORS setup is needed and the backend services stay private. |
| nginx → orders-api (`/api/orders/*`) | Same reason. nginx also gives one place for TLS, rate limiting and access logs later on. |
| orders-api → catalog-api | Before an order is created, orders-api checks that the product exists and is in stock. The catalog owns product data, so orders-api asks through the API instead of reading the catalog tables. |
| catalog-api → Redis | The product list is read far more often than it changes, so it is cached. Orders are not cached: they are written often and must always be up to date for the customer. Details in [Product list cache](#product-list-cache). |
| catalog-api → PostgreSQL (`catalog_db`) | Products and stock are stored durably. |
| orders-api → PostgreSQL (`orders_db`) | Orders and order lines are stored durably. |

## Design decisions

### One PostgreSQL server, one database per service

Each service owns its own database (`catalog_db`, `orders_db`) with its own user, and has no rights on the other one. Both databases live on the same PostgreSQL server.

- **Why a database per service:** services stay loosely coupled. orders-api cannot depend on the catalog's table layout, so the catalog can change its schema without breaking orders. This is the "database per service" pattern of microservices.
- **Why a single server:** it keeps cost and operations simple for a learning project (one RDS instance on AWS, one container locally). Splitting into two servers later is only a connection-string change.
- **Trade-off:** there are no SQL joins or shared transactions between orders and products. The stock check is a network call, and the order stores a copy of the price at purchase time.

### Product list cache

`GET /products` uses the cache-aside pattern (`services/catalog-api/app/cache.py`):

| Setting | Value | Where |
|---|---|---|
| Key | `products:all` (the whole list, one JSON value) | `PRODUCTS_CACHE_KEY` |
| TTL | **60 seconds** | `PRODUCTS_CACHE_TTL_SECONDS` |
| Redis timeout | 0.5 s (connect and read) | `REDIS_TIMEOUT_SECONDS` |

- **Read:** a hit returns the cached list without touching PostgreSQL; a miss reads PostgreSQL and stores the result for 60 s.
- **Invalidation:** the key is deleted when a product is created (`POST /products`) and when stock is reserved (`POST /stock/reservations`), so new products and stock changes appear immediately. The TTL is only a safety net if an invalidation fails.
- **Redis is optional:** without `REDIS_URL`, or when Redis fails or is slower than the timeout, every request is a miss and the API answers from PostgreSQL. Cache errors are logged, never returned to the client.
- `GET /products/{id}` is not cached: it is the source of truth for the detail page and the stock shown before buying.

### Placing an order: stock reservation

```mermaid
sequenceDiagram
    participant C as Client
    participant O as orders-api
    participant K as catalog-api
    participant DB as catalog_db
    C->>O: POST /orders {customerId, lines[productId, quantity]}
    O->>K: POST /stock/reservations (X-Internal-Key, 2 s timeout)
    K->>DB: SELECT ... FOR UPDATE (rows locked in id order)
    alt every product exists and has enough stock
        K->>DB: decrement stock, COMMIT
        K-->>O: 200 [productId, quantity, unitPrice]
        O->>O: save order with catalog prices
        O-->>C: 201 Created + Location
    else unknown product
        K-->>O: 404
        O-->>C: 422, nothing saved
    else not enough stock
        K-->>O: 409
        O-->>C: 409, nothing saved
    else catalog down, too slow or failing
        O-->>C: 503, nothing saved
    end
```

- **Prices come from the catalog**, never from the client: a client cannot choose what it pays.
- **All or nothing:** the reservation checks every line before changing any stock, in a single database transaction.
- **No overselling:** `SELECT ... FOR UPDATE` locks the product rows until the commit. Tested with 5 concurrent orders for the last 3 items: exactly 3 succeeded and the stock ended at 0.
- **Fail closed:** without a stock check there is no order. A 2-second timeout on the call means a hung catalog-api returns a fast 503 instead of blocking order requests.
- **Internal key:** `/stock/reservations` changes stock, so it requires `X-Internal-Key`, a secret shared only by the two services and separate from the admin key.

**Known limitation:** the reservation and the order are saved in two different databases, so there is no shared transaction. If orders-api fails *after* catalog-api reserved the stock (crash, database error, or the response arriving after the timeout), that stock stays decremented without an order. A production system would fix this with a saga (a compensating "release stock" call) or with reservations that expire unless confirmed, and an idempotency key so a retried order is not reserved twice.

### How orders-api finds catalog-api

The address is never hard-coded. orders-api reads it from the environment variable `CATALOG_API_URL`:

| Environment | Value |
|---|---|
| Local (`docker compose`) | `http://catalog-api:8000` (Compose service name, resolved by Docker DNS) |
| Kubernetes | `http://catalog-api.shopflow.svc.cluster.local:8000` (Service DNS name) |
| Linux VM (systemd) | `http://127.0.0.1:8000` |

Database and Redis connections follow the same rule (`DATABASE_URL`, `REDIS_URL`), so the same image runs unchanged in every environment (12-factor config).

## Ports

| Component | Port | Exposed publicly |
|---|---|---|
| nginx | 80 (443 later) | yes |
| catalog-api | 8000 | no |
| orders-api | 8080 | no |
| PostgreSQL | 5432 | no |
| Redis | 6379 | no |
