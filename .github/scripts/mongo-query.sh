#!/usr/bin/env bash
# Read-only mongosh helper. Pipe the query script on stdin.
# The Mongo URI is read on the remote host and is never printed.
# Queries must be read-only (no inserts, updates, deletes, or drops).
#
# Example: echo 'db.user.countDocuments({})' | mongo-query.sh prod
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

# Save the query before anything else can read stdin.
query=$(cat)

remote_script=$(cat <<'REMOTE'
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
# Prod's API URI names no database, so mongosh would land in "test". Pick the app database in that case.
if [ "$target" = sync ]; then default_db=compass_sync; else default_db=prod_calendar; fi
printf 'if (db.getName() === "test") { db = db.getSiblingDB("%s"); }\n' "$default_db" >"$tmp"
cat >>"$tmp"
docker run --rm -e U="$U" -v "$tmp:/q.js:ro" mongo:8 \
  sh -c 'QUERY="$(cat /q.js)"; mongosh --quiet "$U" --eval "$QUERY"' 2>&1 |
  sed -E 's#mongodb(\+srv)?://[^ ]*#<uri>#g'
REMOTE
)
# The remote script travels as an argument so stdin stays free for the query.
printf '%s' "$query" | ssh "$host" "bash -c $(printf '%q' "$remote_script") mongo-query $(printf '%q' "$target")"
