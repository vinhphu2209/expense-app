#!/usr/bin/env bash
# Checks a deployed production app from the outside, signed out. Usage: scripts/smoke-test.sh <url>
set -euo pipefail

url="${1:?usage: smoke-test.sh <url>}"
url="${url%/}"
get() { curl --silent --show-error --max-time 20 --retry 5 --retry-delay 5 --retry-all-errors "$@"; }
fail() { echo "::error::$1"; exit 1; }

page="$(get --fail "$url/login")" || fail "The sign-in page does not open"
grep -q "Đăng nhập" <<<"$page" || fail "The sign-in page has no sign-in form"
get --fail --output /dev/null "$url/manifest.webmanifest" || fail "The app manifest is missing"

location="$(get --output /dev/null --write-out '%{http_code} %{redirect_url}' "$url/transactions")"
[[ "$location" == 30[1278]" $url/login"* ]] || fail "A signed-out visitor is not sent to the sign-in page"

echo "Smoke test passed."
