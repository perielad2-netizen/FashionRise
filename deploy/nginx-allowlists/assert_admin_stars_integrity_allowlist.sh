#!/usr/bin/env bash
# Assert nginx conf contains P5 Admin Stars Integrity allowlist.
# Usage:
#   deploy/nginx-allowlists/assert_admin_stars_integrity_allowlist.sh [path-to-nginx-conf]
set -euo pipefail

CONF="${1:-}"
if [[ -z "$CONF" ]]; then
  if [[ -f /etc/nginx/sites-available/fashionrise.app ]]; then
    CONF=/etc/nginx/sites-available/fashionrise.app
  else
    CONF="$(cd "$(dirname "$0")" && pwd)/admin-stars-integrity.conf.snippet"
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

require 'location = /api/v1/admin/stars/integrity/overview' 'integrity overview'
require 'location = /api/v1/admin/stars/integrity/transactions' 'integrity transactions'
require 'location = /api/v1/admin/stars/integrity/rewards' 'integrity rewards'
require 'location = /api/v1/admin/stars/integrity/alerts' 'integrity alerts'
require 'location = /api/v1/admin/stars/integrity/users/lookup' 'integrity user lookup'
require 'location ~ "\^/api/v1/admin/stars/integrity/users/\[0-9a-fA-F-\]\{36\}\$"' \
  'integrity user regex'

if grep -qE 'location[[:space:]]+\^~[[:space:]]+/api/v1/admin/' "$CONF"; then
  echo "FAIL: ^~ /api/v1/admin/ prefix would hide regex allowlists" >&2
  fail=1
else
  echo "OK: no ^~ /api/v1/admin/ prefix"
fi

if [[ "$fail" -ne 0 ]]; then
  exit 1
fi
echo "PASS: admin stars integrity nginx allowlist present in $CONF"
