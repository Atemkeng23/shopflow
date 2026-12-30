# ShopFlow

Microservices e-commerce demo: FastAPI catalog, Spring Boot orders, PostgreSQL, Redis.
Built step by step to practice DevOps (Docker, CI/CD, AWS, Terraform, Ansible, Kubernetes, monitoring).

## Repository layout

- `services/`: catalog-api, orders-api and the web front
- `infra/`: server deployment (`vm/`) and PostgreSQL init scripts; Terraform and Ansible come later
- `k8s/`: Kubernetes manifests and Helm chart (step 11)
- `tests/e2e/`: Playwright end-to-end tests
- `docs/`: architecture, [clean code conventions](docs/clean-code.md) and the [definition of done](docs/definition-of-done.md)

## Run the whole shop with Docker

You only need Docker (Docker Desktop on Windows or macOS). Python, Java and Node are not required.

```bash
cp .env.example .env            # then replace the two keys with your own values
docker compose up -d --build    # builds the three images and starts everything
```

Open http://localhost:8088 once `docker compose ps` shows every service as `healthy`. The first run takes
longer, because Docker downloads the base images and the Maven and pip dependencies.

| Service | Image | Used by |
|---|---|---|
| `web` | `shopflow/web:dev` (nginx, non-root) | your browser, on port 8088 (the only published port) |
| `catalog-api` | `shopflow/catalog-api:dev` | `web` and `orders-api` |
| `orders-api` | `shopflow/orders-api:dev` | `web` |
| `postgres` | `postgres:18-alpine` | the two APIs |
| `redis` | `redis:8-alpine` | `catalog-api` |

The containers share two networks. `frontend` connects `web` to the APIs, and `backend`, which has no
route to the outside, connects the APIs to PostgreSQL and Redis. The front cannot reach the database:
from `web`, the name `postgres` does not resolve.

Services start in dependency order: PostgreSQL and Redis first, then catalog-api, orders-api and
finally nginx, each one waiting until the previous ones report `healthy`. Compose refuses to start if
a variable from `.env` is missing, so a forgotten key shows up at launch and not on the first order.

```bash
docker compose ps                   # state and health of each service
docker compose logs -f orders-api   # follow one service's logs
docker compose down                 # stop and remove the containers, keep the data
docker compose down -v              # also delete the database volume: every product and order is lost
```

nginx looks up the API addresses once, when it starts. If you rebuild or recreate an API container, it
may get a new address, so run `docker compose restart web` afterwards.

## Run it locally

To work on the code of an API, run that API on the host and PostgreSQL, Redis and nginx in Docker
with `compose.dev.yaml`. Stop the full stack first (`docker compose down`), because both use port 8088.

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
The passwords and keys on this page and in `compose.dev.yaml` and `infra/postgres/init/` (`catalog`,
`dev-admin`, `dev-internal`) only open a local development stack. Production secrets are generated on
the server and never committed (see [infra/vm/README.md](infra/vm/README.md)).
nginx routes `/api/catalog/*` to catalog-api, `/api/orders*` to orders-api, and blocks `/api/catalog/stock/*` (internal only).

## Before your first commit

Every commit goes through the [pre-commit](https://pre-commit.com) hooks listed in
`.pre-commit-config.yaml`. Gitleaks scans the staged changes for secrets first (rules and exceptions
in `.gitleaks.toml`). The other hooks check basic file hygiene (trailing spaces, final newline, LF
line endings, valid YAML and JSON, no private key, executable bits), then run ruff on Python,
ShellCheck on shell scripts and Prettier on JavaScript, TypeScript, CSS and HTML.

If a check fails, Git refuses the commit. Most hooks fix the files themselves: `git add` them again
and commit.

```bash
python -m pip install pre-commit==4.7.0
python -m pre_commit install          # once per clone: installs .git/hooks/pre-commit
python -m pre_commit run --all-files  # check the whole repository
```

`.git-blame-ignore-revs` lists the commit that reformatted the whole code base. GitHub skips it in
its blame view. To skip it locally too, run once per clone:
`git config blame.ignoreRevsFile .git-blame-ignore-revs`.

## Deploy on a Linux server

One idempotent script turns a fresh Ubuntu 24.04 server into a running, hardened ShopFlow host
(systemd services, nginx, PostgreSQL 18, Redis, ufw, key-only SSH, fail2ban, bounded logs):

```bash
git clone https://github.com/Atemkeng23/shopflow.git
sudo ADMIN_USER="$USER" bash shopflow/infra/vm/bootstrap.sh
```

The details are in [infra/vm/README.md](infra/vm/README.md). I tested the script by destroying the server and rebuilding it from scratch.

## Tests

| Scope | Command | Count |
|---|---|---|
| catalog-api | `cd services/catalog-api && pytest` | 29 |
| orders-api | `cd services/orders-api && ./mvnw test` (Docker needed for Testcontainers) | 35 |
| Front (cart model, money) | `cd services/web && npm test` (Node's built-in runner, no dependency) | 15 |
| End-to-end (browser) | `cd tests/e2e && npm ci && npx playwright install chromium && npm run typecheck && E2E_ADMIN_KEY=dev-admin npx playwright test` | 7 |

The end-to-end tests drive a real Chromium through nginx: browse, product details, cart (quantities, exact total, remove, survives reload), order confirmation, stock decrease, "My orders", out-of-stock conflict, and an XSS check. Each test creates its own uniquely named products, so it never depends on existing data. Those products stay in the database, so run the suite against a disposable stack.

The tests follow the **Page Object Model**. `tests/e2e/pages/` holds one class per page or component (`ShopPage`, `ProductCard`, `ProductDialog`, `CartPanel`, `OrdersPanel`) and is the only place that knows selectors, so the specs read as business steps (`shop.product(name).addToCart(2)`, `shop.cart.placeOrder()`). Playwright fixtures (`fixtures.ts`) inject `shop` and `api` into every test, and test data goes through the APIs (`api/ShopApi.ts`), never through the UI. `npm run typecheck` runs `tsc`, because Playwright executes TypeScript without checking types.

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
| SSH key rejected although `authorized_keys` looked correct | Piping the key from Windows PowerShell 5.1 into the server added a UTF-8 BOM and CRLF line endings, invisible on screen | Inspect bytes with `od -c` / `cat -A`; strip with `sed` / `tr -d '\r'`; write files from PowerShell with `UTF8Encoding($false)` |
| Hand-written sshd config was not tested by `sshd -t` on the new server: `Missing privilege separation directory: /run/sshd` | Ubuntu 24.04 starts sshd on the first connection (socket activation); on a fresh server `/run/sshd` does not exist yet. The rehearsal on the hand-built VM could not catch it | `bootstrap.sh` creates `/run/sshd` before `sshd -t`. Lesson: test deployment scripts on a server rebuilt from scratch |
| The shop stopped answering in the browser after the deployment lab | WSL shuts a distribution down a few seconds after its last session closes; a real server keeps running | Keep a session open (`ssh shopflow-vm`) while using the WSL server |
| `mvnw` and `bootstrap.sh` were stored as non-executable in Git (`100644`); `./mvnw` would fail with "Permission denied" on a Linux CI runner | Files committed from Windows: the file system has no executable bit, so Git records none | `git add --chmod=+x <file>`; the `check-shebang-scripts-are-executable` pre-commit hook now catches it |
| After merging two stacked PRs, a deleted file came back and README sections were duplicated | The first PR was squash-merged, but the second branch still carried its original commits, so the squash of the second one combined both histories badly | Compare `main` with the reviewed branch tip (`git diff <tip> main`) after a merge; restore the reviewed state (#20). Next time: rebase the dependent branch onto `main` before merging, or do not stack PRs |
| The ruleset file allowed merge commits only, while GitHub still enforced squash merges and linear history | #31 edited `.github/rulesets/protect-main.json` but the ruleset was never re-applied with `gh api`, so the repository described one rule and GitHub enforced another | Reverted to squash (#32), so the file matches the live ruleset again. A change to the file must be followed by `gh api -X PUT .../rulesets/<id> --input ...`; a CI check comparing both is planned for step 8 |
| A PR fix pushed after the merge never reached `main` | The commit was pushed a minute after the PR was merged; the push recreated the deleted branch instead | Check the list of commits in the merged PR before calling it done; the fix was cherry-picked into #29 |
| The order form returned a 405 when the web container ran without orders-api | The Docker DNS did not know `orders-api`, so the lookup went to the home router, which answers 127.0.0.1 for any unknown name: nginx proxied the order to itself | Start the whole stack with `docker compose up`, which creates every service and starts nginx last (`depends_on` with `service_healthy`). `nslookup` of a made-up name shows whether your network does this |
