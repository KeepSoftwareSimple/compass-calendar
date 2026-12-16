#!/usr/bin/env bash
# Read-only mongosh helper. Pipe the query script on stdin.
# The Mongo URI is read on the remote host and is never printed.
# Queries must be read-only (no inserts, updates, deletes, or drops).
set -euo pipefail

usage() {
  printf 'usage: %s <prod|staging> [api|sync]\n' "${0##*/}" >&2
  printf '  Pipe a read-only mongosh script on stdin.\n' >&2
}

which=${1:-}
target=${2:-api}

case "$which" in
  prod) host=compass-prod ;;
  staging) host=compass-staging ;;
  ''|-h|--help)
    usage
    exit 2
    ;;
  *)
    printf 'unknown environment: %s\n' "$which" >&2
    usage
    exit 2
    ;;
esac

case "$target" in
  api | sync) ;;
  *)
    printf 'unknown target: %s (expected api or sync)\n' "$target" >&2
    usage
    exit 2
    ;;
esac

ssh "$host" "bash -se" "$target" <<'REMOTE'
set -euo pipefail
target=$1
cd ~/compass
if [ "$target" = sync ]; then
  U=$(
    awk '/^sync:/{f=1;next} f&&/mongoUri:/{sub(/^[^:]*:[ ]*/,"");gsub(/"/,"");print;exit}' compass.yaml
  )
else
  U=$(
    awk '/^mongo:/{f=1;next} f&&/uri:/{sub(/^[^:]*:[ ]*/,"");gsub(/"/,"");print;exit}' compass.yaml
  )
fi
if [ -z "${U:-}" ]; then
  printf 'could not read Mongo URI from compass.yaml for target %s\n' "$target" >&2
  exit 1
fi
tmp=/tmp/q.$$
cleanup() {
  rm -f "$tmp"
}
trap cleanup EXIT
cat >"$tmp"
docker run --rm -e U="$U" -v "$tmp:/q.js:ro" mongo:8 \
  sh -c 'mongosh --quiet "$U" /q.js' 2>&1 |
  sed -E 's#mongodb(\+srv)?://[^ ]*#<uri>#g'
REMOTE