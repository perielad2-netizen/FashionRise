#!/usr/bin/env bash
# Assert nginx conf allows DELETE on Admin Customers detail UUID path.
# Usage:
#   deploy/nginx-allowlists/assert_admin_customers_delete_allowlist.sh [path-to-nginx-conf]
set -euo pipefail

CONF="${1:-}"
if [[ -z "$CONF" ]]; then
  if [[ -f /etc/nginx/sites-available/fashionrise.app ]]; then
    CONF=/etc/nginx/sites-available/fashionrise.app
  else
    CONF="$(cd "$(dirname "$0")" && pwd)/../docs-snippet-unused"
  fi
fi

if [[ ! -f "$CONF" ]]; then
  echo "FAIL: conf not found: $CONF" >&2
  exit 1
fi

fail=0
require() {
  local pat="$1"
  local label="$2"
  if ! grep -qE "$pat" "$CONF"; then
    echo "FAIL: missing $label ($pat) in $CONF" >&2
    fail=1
  else
    echo "OK: $label"
  fi
}

require 'location ~ "\^/api/v1/admin/customers/\[0-9a-fA-F-\]\{36\}\$"' \
  'customers UUID regex location'
require 'limit_except GET DELETE OPTIONS' 'customers UUID allows GET DELETE OPTIONS'

# Fail if the UUID customers location still only allows GET (old broken allowlist).
if grep -nE 'location ~ "\^/api/v1/admin/customers/\[0-9a-fA-F-\]\{36\}\$"' "$CONF" | head -1 >/dev/null; then
  # Extract a small window after the location line and ensure DELETE appears before the next location.
  if ! awk '
    /location ~ "\^\/api\/v1\/admin\/customers\/\[0-9a-fA-F-\]\{36\}\$"/ {inblock=1}
    inblock && /limit_except[[:space:]]+GET[[:space:]]+DELETE[[:space:]]+OPTIONS/ {found=1}
    inblock && /location / && !/customers\/\[0-9a-fA-F-\]\{36\}\$/ {exit}
    END { exit(found ? 0 : 1) }
  ' "$CONF"; then
    echo "FAIL: customers UUID location missing limit_except GET DELETE OPTIONS" >&2
    fail=1
  else
    echo "OK: customers UUID location limit_except includes DELETE"
  fi
fi

if grep -qE 'location[[:space:]]+\^~[[:space:]]+/api/v1/admin/' "$CONF"; then
  echo "FAIL: ^~ /api/v1/admin/ prefix would hide regex allowlists" >&2
  fail=1
else
  echo "OK: no ^~ /api/v1/admin/ prefix"
fi

if [[ "$fail" -ne 0 ]]; then
  exit 1
fi
echo "PASS: admin customers DELETE nginx allowlist present in $CONF"
