#!/bin/bash
# Prepares local .env and runtime environment.json files from *.example templates under deploy/.
# Never overwrites existing files. Generates strong random secrets for DB_PASSWORD and
# SESSION_JWT_SECRET when openssl is available.
#
#   deploy/scripts/configure.sh

set -euo pipefail

DEPLOY_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

gen_hex() {
    local bytes="$1"
    if command -v openssl >/dev/null 2>&1; then
        openssl rand -hex "$bytes"
    else
        echo ""
    fi
}

copy_if_missing() {
    local src="$1"
    local dst="$2"
    if [ -f "$dst" ]; then
        echo "Keeping existing: ${dst#"$DEPLOY_ROOT"/}"
        return 1
    fi
    cp "$src" "$dst"
    echo "Created: ${dst#"$DEPLOY_ROOT"/}"
    return 0
}

copy_if_missing "$DEPLOY_ROOT/edge/environment.example" "$DEPLOY_ROOT/edge/.env" || true

if copy_if_missing "$DEPLOY_ROOT/apps/api/environment.example" "$DEPLOY_ROOT/apps/api/.env"; then
    db_pass="$(gen_hex 20)"
    jwt_secret="$(gen_hex 32)"
    if [ -n "$db_pass" ] && [ -n "$jwt_secret" ]; then
        tmp="$(mktemp)"
        sed \
            -e "s|^DB_PASSWORD=CHANGE_ME_STRONG_DB_PASSWORD$|DB_PASSWORD=${db_pass}|" \
            -e "s|^SESSION_JWT_SECRET=CHANGE_ME_STRONG_JWT_SECRET$|SESSION_JWT_SECRET=${jwt_secret}|" \
            "$DEPLOY_ROOT/apps/api/.env" > "$tmp"
        mv "$tmp" "$DEPLOY_ROOT/apps/api/.env"
        echo "Generated random DB_PASSWORD and SESSION_JWT_SECRET in apps/api/.env"
    fi
fi

copy_if_missing "$DEPLOY_ROOT/apps/web/environment.example" "$DEPLOY_ROOT/apps/web/.env" || true
copy_if_missing "$DEPLOY_ROOT/apps/web/environment.json.example" "$DEPLOY_ROOT/apps/web/environment.json" || true

echo ""
echo "Review remaining CHANGE_ME placeholders and hostnames before running docker compose up -d:"
grep -rn "CHANGE_ME\|example\.com" \
    "$DEPLOY_ROOT/edge/.env" \
    "$DEPLOY_ROOT/apps/api/.env" \
    "$DEPLOY_ROOT/apps/web/.env" \
    "$DEPLOY_ROOT/apps/web/environment.json" || echo "No placeholders remaining."
