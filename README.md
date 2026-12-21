# ShopFlow

Microservices e-commerce demo: FastAPI catalog, Spring Boot orders, PostgreSQL, Redis.
Built step by step to practice DevOps (Docker, CI/CD, AWS, Terraform, Ansible, Kubernetes, monitoring).

## Repository layout

- `services/` — catalog-api, orders-api, web
- `infra/` — Terraform and Ansible
- `k8s/` — Kubernetes manifests and Helm chart
- `docs/` — architecture and project docs

## Problems I ran into

| Problem | Cause | Fix |
|---|---|---|
| PostgreSQL 18 container lost data / ignored the volume | Since PostgreSQL 18 the image stores data in a versioned sub-folder; tutorials still mount `/var/lib/postgresql/data` | Mount the volume on `/var/lib/postgresql` |
| `REVOKE CONNECT` did not stop the catalog user from opening `orders_db` | The user created by `POSTGRES_USER` is a superuser, and superusers ignore privileges | Separate admin user (`postgres`) from non-superuser application roles created by init scripts in `infra/postgres/init` |
| Init script silently skipped | The file had no `.sql` extension; the entrypoint only runs `.sql`, `.sql.gz` and `.sh` | Rename to `00-catalog-db.sql`; read `docker compose logs postgres` first when a container exits |
| `LF will be replaced by CRLF` warnings, risk of `bad interpreter: /bin/sh^M` in containers | Windows line endings with `core.autocrlf=true` | Repo-wide `.gitattributes`: LF everywhere, CRLF only for `.cmd`/`.bat`/`.ps1` |
| `UnsupportedClassVersionError` (class file 69 vs 66) when running Maven | A user-level `JAVA_HOME` still pointed to JDK 22 while the project targets Java 25 | Point `JAVA_HOME` to JDK 25, open a new terminal, `mvnw clean test` |
| A hung catalog-api made orders return 500 instead of 503 | A read timeout while extracting the response body surfaces as a plain `RestClientException`, not `ResourceAccessException` | Catch `RestClientException` in `CatalogClient`; verified with a socket that accepts connections and never answers |
| FastAPI `TestClient` deprecation warning | Starlette moved its test client to `httpx2` | Use `httpx2` in `requirements-dev.txt`; run pytest with `-W error::DeprecationWarning` |
