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
    orders -- "GET /products/{id}<br/>stock check" --> catalog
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
| catalog-api → Redis | The product list is read far more often than it changes, so it is cached (short TTL, invalidated when a product is created or updated). Orders are not cached: they are written often and must always be up to date for the customer. |
| catalog-api → PostgreSQL (`catalog_db`) | Products and stock are stored durably. |
| orders-api → PostgreSQL (`orders_db`) | Orders and order lines are stored durably. |

## Design decisions

### One PostgreSQL server, one database per service

Each service owns its own database (`catalog_db`, `orders_db`) with its own user, and has no rights on the other one. Both databases live on the same PostgreSQL server.

- **Why a database per service:** services stay loosely coupled. orders-api cannot depend on the catalog's table layout, so the catalog can change its schema without breaking orders. This is the "database per service" pattern of microservices.
- **Why a single server:** it keeps cost and operations simple for a learning project (one RDS instance on AWS, one container locally). Splitting into two servers later is only a connection-string change.
- **Trade-off:** there are no SQL joins or shared transactions between orders and products. The stock check is a network call, and the order stores a copy of the price at purchase time.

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
