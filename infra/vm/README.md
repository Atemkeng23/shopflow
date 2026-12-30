# ShopFlow on a single Linux server

`bootstrap.sh` turns a fresh **Ubuntu 24.04** server into a running ShopFlow host:
nginx in front, catalog-api and orders-api as hardened systemd services, PostgreSQL 18,
Redis, a firewall, key-only SSH, fail2ban and bounded logs. It is the automated version
of step 5 (manual deployment), and the reference for the Ansible roles of step 10.

## Run it

On the server, as an administrator who already has an SSH public key in
`~/.ssh/authorized_keys` (cloud providers inject it at creation):

```bash
git clone https://github.com/Atemkeng23/shopflow.git
sudo ADMIN_USER="$USER" bash shopflow/infra/vm/bootstrap.sh
```

| Variable | Default | Meaning |
|---|---|---|
| `ADMIN_USER` | the user who ran `sudo` | the only account allowed to log in over SSH |
| `ORDERS_API_VERSION` | `0.1.0` | GitHub release of orders-api to deploy (`orders-api-v<version>`) |

The script ends with a smoke test through nginx and prints where to find the admin API key.

## Properties

- **Idempotent**: rerun it at any time. Every step checks the current state first; files are
  only replaced when their content differs, and only the services whose code or configuration
  changed are restarted.
- **Secrets are generated once** (`openssl rand -hex 32`) into `/etc/shopflow/*.env`
  (`640 root:<service>`), never printed, never in Git. A rerun keeps them.
- **Verified downloads**: the PostgreSQL signing key fingerprint and the orders-api jar SHA-256
  are checked before anything is installed.
- **Safe SSH**: password login is only disabled if the admin already has a public key.
- **Fails fast**: `set -Eeuo pipefail` and an error trap that prints the failing line.

## Layout on the server

| Path | Content |
|---|---|
| `/opt/shopflow/catalog-api` | code + virtualenv, owned by root (the service can read, not modify) |
| `/opt/shopflow/orders-api` | `orders-api.jar` + `VERSION`, owned by root |
| `/etc/shopflow/*.env` | secrets, readable only by their service |
| `/srv/shopflow/web` | the static front served by nginx |
| `/etc/systemd/system/shopflow-*.service` | the two services, hardened (`systemd-analyze security`: 0.9) |

## Files

| File | Installed as |
|---|---|
| `files/systemd/shopflow-catalog.service`, `shopflow-orders.service` | `/etc/systemd/system/` |
| `files/ssh/10-shopflow-hardening.conf` | `/etc/ssh/sshd_config.d/` (`@ADMIN_USER@` replaced) |
| `files/fail2ban/shopflow-sshd.local` | `/etc/fail2ban/jail.d/` |
| `files/journald/10-shopflow.conf` | `/etc/systemd/journald.conf.d/` |
| `services/web/nginx/default.conf.template` (shared with development) | `/etc/nginx/sites-available/shopflow` |

## Tested from scratch

I validated the script by destroying the server and rebuilding it: `wsl --unregister`, a fresh
Ubuntu 24.04, the SSH key injected (as cloud-init does), `git clone`, then `bootstrap.sh`, which took
1 min 43 s. A second run reported `nothing changed, nothing restarted`. Both services scored 0.9 SAFE
in `systemd-analyze security`, the shop answered through nginx, and SSH accepted the key only.

On WSL, keep a session open (`ssh shopflow-vm`) while using the server: WSL stops a distribution
a few seconds after its last session closes.

## Known limitations

- Single server: a crash means a few seconds of downtime (systemd restarts the service).
  Replicas behind a load balancer come with Kubernetes (step 11).
- HTTP only: HTTPS needs a domain name and a certificate (Let's Encrypt), added with the cloud setup.
- Redis 7.0 and nginx 1.24 come from Ubuntu (development uses 8 and 1.30): only basic features are
  used, and Ubuntu provides the security updates.
