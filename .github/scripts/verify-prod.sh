#!/usr/bin/env bash
# One-command post-deploy check for production (run from a trusted machine with ssh compass-prod).
set -euo pipefail

ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
# shellcheck source=deploy-health-check.sh
source "$ROOT/deploy-health-check.sh"
# deploy-health-check.sh relaxes errexit when sourced; restore it.
set -euo pipefail

BASE_URL=https://www.compasscalendar.com
API_URL=$BASE_URL/api

usage() {
  printf 'usage: %s <tag> [since]\n' "${0##*/}" >&2
  printf '  since: docker logs --since value for api-proxy (default: 10m)\n' >&2
}

tag=${1:-}
since=${2:-10m}

if [ -z "$tag" ] || [ "$tag" = -h ] || [ "$tag" = --help ]; then
  usage
  exit 2
fi

expected=${tag#v}
failed=0

report() {
  local name=$1
  local ok=$2
  if [ "$ok" = 1 ]; then
    printf 'PASS %s\n' "$name"
  else
    printf 'FAIL %s\n' "$name" >&2
    failed=1
  fi
}

check_version() {
  local body actual
  if ! body=$(curl -fsS -L --max-time 20 "${BASE_URL}/version.json"); then
    report version-json 0
    return
  fi
  actual=$(printf '%s' "$body" | extract_version_json)
  if [ -n "$actual" ] && [ "$actual" = "$expected" ]; then
    report version-json 1
  else
    printf 'expected version %s, got %s\n' "$expected" "${actual:-<missing>}" >&2
    report version-json 0
  fi
}

check_http_200() {
  local name=$1
  local url=$2
  local code
  code=$(curl -sS -L --max-time 20 -o /dev/null -w '%{http_code}' "$url") || code=000
  if [ "$code" = 200 ]; then
    report "$name" 1
  else
    printf '%s returned HTTP %s\n' "$url" "$code" >&2
    report "$name" 0
  fi
}

check_api_health() {
  local body
  if ! body=$(curl -fsS -L --max-time 20 "${API_URL}/health"); then
    report api-health 0
    return
  fi
  if grep -Eq '"status"[[:space:]]*:[[:space:]]*"ok"' <<< "$body"; then
    report api-health 1
  else
    printf 'unexpected /api/health body\n' >&2
    report api-health 0
  fi
}

# nginx combined access_log: `"$request" $status` (see self-host/api-proxy/nginx.conf).
count_api_proxy_5xx() {
  ssh compass-prod "docker logs --since $(printf '%q' "$since") compass-api-proxy-1 2>&1" |
    sed -nE 's/.*"(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS) [^"]*" ([0-9]{3}) .*/\2/p' |
    awk '$1 >= 500 && $1 < 600 { c++ } END { print c+0 }'
}

check_proxy_5xx() {
  local count
  if ! count=$(count_api_proxy_5xx); then
    report api-proxy-5xx 0
    return
  fi
  if [ "$count" = 0 ]; then
    report api-proxy-5xx 1
  else
    printf 'api-proxy logged %s 5xx response(s) in the last %s\n' "$count" "$since" >&2
    report api-proxy-5xx 0
  fi
}

check_version
check_api_health
check_http_200 home "$BASE_URL/"
check_http_200 meet-tyler "${BASE_URL}/meet/tyler"
check_http_200 meet-root "${BASE_URL}/meet"
check_proxy_5xx

exit "$failed"
