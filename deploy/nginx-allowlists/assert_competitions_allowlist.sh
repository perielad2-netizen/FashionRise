#!/usr/bin/env bash
# Assert nginx conf contains competitions + reward confirmation allowlist.
# Usage:
#   deploy/nginx-allowlists/assert_competitions_allowlist.sh [path-to-nginx-conf]
# Exit 0 on pass, 1 on fail.
set -euo pipefail

CONF="${1:-}"
if [[ -z "$CONF" ]]; then
  if [[ -f /etc/nginx/sites-available/fashionrise.app ]]; then
    CONF=/etc/nginx/sites-available/fashionrise.app
  else
    CONF="$(cd "$(dirname "$0")" && pwd)/competitions.conf.snippet"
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

require 'location = /api/v1/competitions/status' 'status location'
require 'location = /api/v1/competitions/awards/pending' 'awards pending location'
require 'location = /api/v1/competitions/streak' 'streak location'
require 'location = /api/v1/competitions/streak/check-in' 'streak check-in location'
require 'location = /api/v1/competitions/rewards/confirmations/pending' 'confirmations pending location'
require 'location ~ "\^/api/v1/competitions/rewards/confirmations/\[0-9a-fA-F-\]\{36\}/ack\$"' \
  'confirmations ack regex location'

# Ensure we are not opening a whole /competitions/ prefix
if grep -qE 'location[[:space:]]+/api/v1/competitions/' "$CONF"; then
  echo "FAIL: broad /api/v1/competitions/ prefix allowlist is not permitted" >&2
  fail=1
else
  echo "OK: no broad /api/v1/competitions/ prefix"
fi

if [[ "$fail" -ne 0 ]]; then
  exit 1
fi
echo "PASS: competitions nginx allowlist present in $CONF"
