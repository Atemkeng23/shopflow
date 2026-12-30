#!/usr/bin/env bash
#
# bootstrap.sh - turn a fresh Ubuntu 24.04 server into a running ShopFlow host.
#
# Idempotent: run it as many times as you want; it only changes what differs and
# only restarts the services whose code or configuration changed.
#
# Usage (from a checkout of the repository, on the server):
#   sudo ADMIN_USER=franck bash infra/vm/bootstrap.sh
#
# Optional environment variables:
#   ADMIN_USER          account allowed to log in over SSH (default: the user who ran sudo)
#   ORDERS_API_VERSION  orders-api release to deploy (default: 0.1.0)
#
# What it does (lessons 5.1 to 5.4): system packages, PostgreSQL 18 from the official
# repository (signing key checked), service users, secrets, databases, catalog-api,
# orders-api, systemd units, nginx, ufw, SSH hardening, fail2ban, journald limits,
# then a smoke test through nginx.

# -E: the ERR trap also fires inside functions; -e: stop at the first error;
# -u: an unset variable is an error; -o pipefail: a failing command inside a pipe fails the pipe.
set -Eeuo pipefail

# ---------- Settings ----------

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
readonly REPO_ROOT
readonly FILES_DIR="${REPO_ROOT}/infra/vm/files"
readonly ADMIN_USER="${ADMIN_USER:-${SUDO_USER:-}}"
readonly ORDERS_API_VERSION="${ORDERS_API_VERSION:-0.1.0}"
readonly GITHUB_RELEASES="https://github.com/Atemkeng23/shopflow/releases/download"

readonly APP_DIR="/opt/shopflow"
readonly SECRETS_DIR="/etc/shopflow"
readonly WEB_DIR="/srv/shopflow/web"
readonly CATALOG_ENV="${SECRETS_DIR}/catalog-api.env"
readonly ORDERS_ENV="${SECRETS_DIR}/orders-api.env"

readonly PGDG_KEY_URL="https://www.postgresql.org/media/keys/ACCC4CF8.asc"
readonly PGDG_KEY_FILE="/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc"
readonly PGDG_FINGERPRINT="B97B0AFCAA1A47F044F244A07FCC7D46ACCC4CF8"

readonly CATALOG_PORT=8000
readonly ORDERS_PORT=8080
readonly HEALTH_TIMEOUT_SECONDS=90

# Units to restart at the end because their code or configuration changed.
declare -a UNITS_TO_RESTART=()
NEEDS_DAEMON_RELOAD=false

# ---------- Helpers ----------

log() { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }
info() { printf '    %s\n' "$*"; }
die() { printf '\n\033[1;31mERROR: %s\033[0m\n' "$*" >&2; exit 1; }

on_error() { die "line $1: '$2' failed (exit code $3)"; }
trap 'on_error "${LINENO}" "${BASH_COMMAND}" "$?"' ERR

apt_install() {
    DEBIAN_FRONTEND=noninteractive apt-get install -y -q \
        -o Dpkg::Options::=--force-confdef -o Dpkg::Options::=--force-confold "$@" >/dev/null
}

# Copies SOURCE to TARGET only if the content differs.
# Returns 0 when the file was (re)installed, 1 when it was already up to date,
# so it must be called in an `if` (a bare call returning 1 would stop the script).
install_if_changed() {
    local source=$1 target=$2 mode=$3 owner=${4:-root} group=${5:-root}
    if [[ -f "${target}" ]] && cmp -s "${source}" "${target}"; then
        return 1
    fi
    install -D -m "${mode}" -o "${owner}" -g "${group}" "${source}" "${target}"
    info "updated ${target}"
    return 0
}

restart_later() { UNITS_TO_RESTART+=("$1"); }

# Value of KEY in an env file (KEY=value lines).
env_value() { sed -n "s/^$2=//p" "$1"; }

# ---------- Steps ----------

check_preconditions() {
    log "Checking preconditions"
    [[ ${EUID} -eq 0 ]] || die "run as root: sudo ADMIN_USER=<you> bash $0"
    [[ -n "${ADMIN_USER}" && "${ADMIN_USER}" != "root" ]] || die "set ADMIN_USER to your (non-root) account"
    id "${ADMIN_USER}" >/dev/null 2>&1 || die "user ${ADMIN_USER} does not exist"
    # shellcheck source=/dev/null
    . /etc/os-release
    [[ "${ID}" == "ubuntu" && "${VERSION_ID}" == "24.04" ]] || die "Ubuntu 24.04 required (found ${PRETTY_NAME})"
    [[ "$(ps -p 1 -o comm=)" == "systemd" ]] || die "systemd is not PID 1 (on WSL: set [boot] systemd=true in /etc/wsl.conf)"
    info "root, Ubuntu ${VERSION_ID}, systemd, admin user: ${ADMIN_USER}"
}

fix_wsl_console() {
    # WSL has no physical console: getty@tty1 fails in a loop and marks the system "degraded".
    if grep -qi microsoft /proc/sys/kernel/osrelease; then
        log "WSL detected: masking getty@tty1"
        systemctl mask --quiet getty@tty1.service
        systemctl reset-failed
    fi
}

install_system_packages() {
    log "Updating the system and installing packages"
    apt-get update -q >/dev/null
    DEBIAN_FRONTEND=noninteractive apt-get upgrade -y -q \
        -o Dpkg::Options::=--force-confdef -o Dpkg::Options::=--force-confold >/dev/null
    apt_install curl ca-certificates gnupg gettext-base \
        nginx redis-server python3-venv openjdk-25-jre-headless \
        ufw openssh-server fail2ban python3-systemd
    info "system up to date, base packages installed"
}

install_postgresql() {
    log "Installing PostgreSQL 18 from the official repository"
    install -d -m 755 "$(dirname "${PGDG_KEY_FILE}")"
    curl -fsSL -o "${PGDG_KEY_FILE}" "${PGDG_KEY_URL}"
    local fingerprint gnupg_home
    gnupg_home=$(mktemp -d)   # throwaway keyring: do not leave /root/.gnupg behind
    fingerprint=$(GNUPGHOME="${gnupg_home}" gpg --show-keys --with-colons "${PGDG_KEY_FILE}" 2>/dev/null \
        | awk -F: '/^fpr:/ {print $10; exit}')
    rm -rf "${gnupg_home}"
    [[ "${fingerprint}" == "${PGDG_FINGERPRINT}" ]] \
        || die "PostgreSQL signing key fingerprint mismatch: got ${fingerprint}"
    info "signing key verified: ${fingerprint}"

    local sources
    sources=$(mktemp)
    # shellcheck source=/dev/null
    . /etc/os-release
    cat >"${sources}" <<EOF
Types: deb
URIs: https://apt.postgresql.org/pub/repos/apt
Suites: ${VERSION_CODENAME}-pgdg
Components: main
Signed-By: ${PGDG_KEY_FILE}
EOF
    if install_if_changed "${sources}" /etc/apt/sources.list.d/pgdg.sources 644; then
        apt-get update -q >/dev/null
    fi
    rm -f "${sources}"
    apt_install postgresql-18
    info "$(psql --version)"
}

create_service_users() {
    log "Creating service users"
    local user
    for user in catalog orders; do
        if id "${user}" >/dev/null 2>&1; then
            info "${user}: already exists"
        else
            useradd --system --user-group --no-create-home \
                --home-dir "${APP_DIR}/${user}-api" --shell /usr/sbin/nologin "${user}"
            info "${user}: created"
        fi
    done
    install -d -o root -g root -m 755 "${APP_DIR}" "${SECRETS_DIR}" "${WEB_DIR}"
}

generate_secrets() {
    log "Secrets"
    if [[ -f "${CATALOG_ENV}" && -f "${ORDERS_ENV}" ]]; then
        info "already present: kept (regenerating them would lock the apps out of their databases)"
        return
    fi
    [[ ! -f "${CATALOG_ENV}" && ! -f "${ORDERS_ENV}" ]] \
        || die "only one of ${CATALOG_ENV} and ${ORDERS_ENV} exists: restore the other one or remove both"

    local catalog_db_password orders_db_password admin_api_key internal_api_key
    catalog_db_password=$(openssl rand -hex 32)
    orders_db_password=$(openssl rand -hex 32)
    admin_api_key=$(openssl rand -hex 32)
    internal_api_key=$(openssl rand -hex 32)

    # Create each file with its final permissions first, then write the secrets into it.
    install -m 640 -o root -g catalog /dev/null "${CATALOG_ENV}"
    cat >"${CATALOG_ENV}" <<EOF
DATABASE_URL=postgresql+psycopg://catalog:${catalog_db_password}@127.0.0.1:5432/catalog_db
REDIS_URL=redis://127.0.0.1:6379/0
ADMIN_API_KEY=${admin_api_key}
INTERNAL_API_KEY=${internal_api_key}
EOF
    install -m 640 -o root -g orders /dev/null "${ORDERS_ENV}"
    cat >"${ORDERS_ENV}" <<EOF
DATABASE_URL=jdbc:postgresql://127.0.0.1:5432/orders_db
DATABASE_USER=orders
DATABASE_PASSWORD=${orders_db_password}
CATALOG_API_URL=http://127.0.0.1:${CATALOG_PORT}
CATALOG_INTERNAL_KEY=${internal_api_key}
EOF
    info "generated ${CATALOG_ENV} and ${ORDERS_ENV} (never printed)"
}

# Creates ROLE and DATABASE if missing and (re)sets the role password from the secrets file,
# so the database always matches the env file, even after a restore.
# The password goes through stdin, never through the command line (visible in ps).
ensure_database() {
    local role=$1 database=$2 password=$3
    runuser -u postgres -- psql -v ON_ERROR_STOP=1 -q <<SQL
SELECT 'CREATE ROLE ${role} LOGIN' WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '${role}')\gexec
ALTER ROLE ${role} WITH LOGIN PASSWORD '${password}';
SELECT 'CREATE DATABASE ${database} OWNER ${role}' WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = '${database}')\gexec
REVOKE CONNECT ON DATABASE ${database} FROM PUBLIC;
SQL
    info "${database}: owned by ${role}, PUBLIC connect revoked"
}

setup_databases() {
    log "Databases"
    systemctl enable --now --quiet postgresql redis-server
    local catalog_password orders_password
    catalog_password=$(env_value "${CATALOG_ENV}" DATABASE_URL | sed -E 's#^[^:]+://catalog:([^@]+)@.*#\1#')
    orders_password=$(env_value "${ORDERS_ENV}" DATABASE_PASSWORD)
    ensure_database catalog catalog_db "${catalog_password}"
    ensure_database orders orders_db "${orders_password}"
}

deploy_catalog_api() {
    log "Deploying catalog-api"
    local source="${REPO_ROOT}/services/catalog-api"
    local target="${APP_DIR}/catalog-api"
    local code_changed=false
    install -d -o root -g root -m 755 "${target}"

    if ! diff -rq "${source}/app" "${target}/app" >/dev/null 2>&1; then
        rm -rf "${target}/app.new"
        cp -R "${source}/app" "${target}/app.new"
        rm -rf "${target}/app"
        mv "${target}/app.new" "${target}/app"   # swap at the end: never a half-copied app
        code_changed=true
        info "code updated"
    fi
    if install_if_changed "${source}/requirements.txt" "${target}/requirements.txt" 644; then
        code_changed=true
    fi
    if [[ ! -x "${target}/venv/bin/python" ]]; then
        python3 -m venv "${target}/venv"
        code_changed=true
    fi
    if ${code_changed}; then
        "${target}/venv/bin/pip" install --no-cache-dir --quiet -r "${target}/requirements.txt"
        info "dependencies installed"
        restart_later shopflow-catalog
    else
        info "already up to date"
    fi
}

deploy_orders_api() {
    log "Deploying orders-api ${ORDERS_API_VERSION}"
    local target="${APP_DIR}/orders-api"
    local version_file="${target}/VERSION"
    install -d -o root -g root -m 755 "${target}"

    if [[ -f "${version_file}" && "$(cat "${version_file}")" == "${ORDERS_API_VERSION}" ]]; then
        info "version ${ORDERS_API_VERSION} already installed"
        return
    fi
    local jar="orders-api-${ORDERS_API_VERSION}.jar"
    local url="${GITHUB_RELEASES}/orders-api-v${ORDERS_API_VERSION}"
    local download
    download=$(mktemp -d)
    curl -fsSL -o "${download}/${jar}" "${url}/${jar}"
    curl -fsSL -o "${download}/${jar}.sha256" "${url}/${jar}.sha256"
    (cd "${download}" && sha256sum --quiet -c "${jar}.sha256") || die "checksum mismatch for ${jar}"
    info "checksum verified"
    install -o root -g root -m 644 "${download}/${jar}" "${target}/orders-api.jar"
    echo "${ORDERS_API_VERSION}" >"${version_file}"
    rm -rf "${download}"
    restart_later shopflow-orders
}

install_systemd_units() {
    log "systemd units"
    local unit
    for unit in shopflow-catalog shopflow-orders; do
        if install_if_changed "${FILES_DIR}/systemd/${unit}.service" "/etc/systemd/system/${unit}.service" 644; then
            NEEDS_DAEMON_RELOAD=true
            restart_later "${unit}"
        fi
    done
    if ${NEEDS_DAEMON_RELOAD}; then
        systemctl daemon-reload
    fi
    systemctl enable --quiet shopflow-catalog shopflow-orders
    info "enabled at boot"
}

configure_nginx() {
    log "nginx and the front"
    if ! diff -rq "${REPO_ROOT}/services/web/public" "${WEB_DIR}" >/dev/null 2>&1; then
        rm -rf "${WEB_DIR:?}"/*
        cp -R "${REPO_ROOT}/services/web/public/." "${WEB_DIR}/"
        info "front updated in ${WEB_DIR}"
    fi

    # Same template as in development. Only our three variables are substituted:
    # nginx's own variables ($host, $remote_addr...) must survive.
    local site
    site=$(mktemp)
    # shellcheck disable=SC2016 # the single quotes are intended: envsubst gets the variable NAMES
    NGINX_PORT=80 CATALOG_UPSTREAM="http://127.0.0.1:${CATALOG_PORT}" ORDERS_UPSTREAM="http://127.0.0.1:${ORDERS_PORT}" \
        envsubst '${NGINX_PORT} ${CATALOG_UPSTREAM} ${ORDERS_UPSTREAM}' \
        <"${REPO_ROOT}/services/web/nginx/default.conf.template" \
        | sed "s#/usr/share/nginx/html#${WEB_DIR}#" >"${site}"
    local changed=false
    if install_if_changed "${site}" /etc/nginx/sites-available/shopflow 644; then
        changed=true
    fi
    rm -f "${site}"
    ln -sfn /etc/nginx/sites-available/shopflow /etc/nginx/sites-enabled/shopflow
    if [[ -e /etc/nginx/sites-enabled/default ]]; then
        rm -f /etc/nginx/sites-enabled/default
        changed=true
    fi
    nginx -t -q
    systemctl enable --now --quiet nginx
    if ${changed}; then
        systemctl reload nginx
        info "configuration reloaded"
    fi
}

configure_firewall() {
    log "Firewall (ufw)"
    # SSH is allowed BEFORE enabling, or a remote admin would lock themselves out.
    ufw default deny incoming >/dev/null
    ufw default allow outgoing >/dev/null
    ufw limit 22/tcp comment 'SSH admin, rate limited' >/dev/null
    ufw allow 80/tcp comment 'HTTP shop (nginx)' >/dev/null
    ufw --force enable >/dev/null
    info "$(ufw status | head -n 1): deny incoming, limit 22, allow 80"
}

harden_ssh() {
    log "SSH hardening"
    local admin_home authorized_keys
    admin_home=$(getent passwd "${ADMIN_USER}" | cut -d: -f6)
    authorized_keys="${admin_home}/.ssh/authorized_keys"
    if [[ ! -s "${authorized_keys}" ]]; then
        info "SKIPPED: ${authorized_keys} is missing or empty."
        info "Disabling passwords now would lock ${ADMIN_USER} out. Add a public key, then rerun."
        return
    fi
    local config
    config=$(mktemp)
    sed "s/@ADMIN_USER@/${ADMIN_USER}/" "${FILES_DIR}/ssh/10-shopflow-hardening.conf" >"${config}"
    if install_if_changed "${config}" /etc/ssh/sshd_config.d/10-shopflow-hardening.conf 644; then
        # sshd -t needs /run/sshd, which ssh.service only creates when it starts. On Ubuntu 24.04
        # sshd is socket-activated: on a fresh server nobody has connected yet, so it does not exist.
        install -d -m 755 /run/sshd
        sshd -t || die "invalid SSH configuration, not applied"
        systemctl try-reload-or-restart ssh.service
    fi
    rm -f "${config}"
    info "keys only, no root login, AllowUsers ${ADMIN_USER}"
}

configure_fail2ban() {
    log "fail2ban"
    if install_if_changed "${FILES_DIR}/fail2ban/shopflow-sshd.local" /etc/fail2ban/jail.d/shopflow-sshd.local 644; then
        fail2ban-client -t >/dev/null 2>&1 || die "invalid fail2ban configuration: run fail2ban-client -t"
        restart_later fail2ban
    fi
    systemctl enable --now --quiet fail2ban
    info "sshd jail: 3 failures in 10 min -> 15 min ban on port 22"
}

limit_journal() {
    log "journald limits"
    if install_if_changed "${FILES_DIR}/journald/10-shopflow.conf" /etc/systemd/journald.conf.d/10-shopflow.conf 644; then
        restart_later systemd-journald
    fi
    info "max 500 MB, keep 1 GB free, 1 month retention"
}

start_services() {
    log "Starting services"
    systemctl start shopflow-catalog shopflow-orders
    if [[ ${#UNITS_TO_RESTART[@]} -gt 0 ]]; then
        local unique
        unique=$(printf '%s\n' "${UNITS_TO_RESTART[@]}" | sort -u | tr '\n' ' ')
        # shellcheck disable=SC2086 # word splitting is intended: one argument per unit
        systemctl restart ${unique}
        info "restarted: ${unique}"
    else
        info "nothing changed, nothing restarted"
    fi
}

wait_for() {
    local name=$1 url=$2 deadline=$((SECONDS + HEALTH_TIMEOUT_SECONDS))
    # Connection errors are expected while the service starts: keep curl quiet.
    until curl -fs -o /dev/null "${url}"; do
        ((SECONDS < deadline)) || die "${name} not healthy after ${HEALTH_TIMEOUT_SECONDS}s: journalctl -u ${name}"
        sleep 2
    done
    info "${name}: healthy"
}

smoke_test() {
    log "Smoke test through nginx"
    wait_for shopflow-catalog "http://127.0.0.1:${CATALOG_PORT}/health"
    wait_for shopflow-orders "http://127.0.0.1:${ORDERS_PORT}/actuator/health"
    curl -fsS -o /dev/null http://127.0.0.1/ || die "front not served by nginx"
    curl -fsS -o /dev/null http://127.0.0.1/api/catalog/products || die "/api/catalog not proxied"
    curl -fsS -o /dev/null "http://127.0.0.1/api/orders?customerId=smoke-test" || die "/api/orders not proxied"
    local internal
    internal=$(curl -s -o /dev/null -w '%{http_code}' -X POST http://127.0.0.1/api/catalog/stock/reservations)
    [[ "${internal}" == "404" ]] || die "internal stock endpoint exposed through nginx (HTTP ${internal})"
    info "front, /api/catalog and /api/orders OK; internal endpoint hidden (404)"
}

print_summary() {
    log "Done: ShopFlow is running"
    info "Shop:             http://$(hostname -I | awk '{print $1}')/"
    info "Admin API key:    sudo grep ADMIN_API_KEY ${CATALOG_ENV}"
    info "Service logs:     journalctl -u shopflow-catalog -u shopflow-orders -f"
    info "Security score:   systemd-analyze security shopflow-catalog shopflow-orders"
}

main() {
    check_preconditions
    fix_wsl_console
    install_system_packages
    install_postgresql
    create_service_users
    generate_secrets
    setup_databases
    deploy_catalog_api
    deploy_orders_api
    install_systemd_units
    configure_nginx
    configure_firewall
    harden_ssh
    configure_fail2ban
    limit_journal
    start_services
    smoke_test
    print_summary
}

main "$@"
