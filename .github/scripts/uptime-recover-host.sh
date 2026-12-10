#!/usr/bin/env bash
# Runs on the deployment host. Arguments have already been matched to an allowlist.
set -euo pipefail
service=$1 incident=$2 action=$3
[[ $incident =~ ^[0-9]+$ && ( $action == diagnose || $action == recover ) ]]
case "$service" in
  booking-web) internal_port=9081; path=/meet/health-check; marker='src="/meet/index.js"' ;;
  web) internal_port=9080; path=/week; marker='src="/index.js"' ;;
  *) exit 2 ;;
esac
cd "${COMPASS_DEPLOY_DIR:-$HOME/compass}"
umask 077
mkdir -p .uptime
exec 9>".uptime/$service.lock"
flock -n 9 || { echo "Another repair is running"; exit 1; }
container=$(docker ps -aq --filter "label=com.docker.compose.project=compass" --filter "label=com.docker.compose.service=$service")
[[ $container =~ ^[a-f0-9]+$ ]] || { echo "No unique deployed container; operator required."; exit 1; }
docker inspect --format '{{.Name}} image={{.Image}} state={{.State.Status}} restarts={{.RestartCount}} bindings={{json .HostConfig.PortBindings}}' "$container"
# Inspect configured ports even if the frontend is stopped. Decline ambiguous or public bindings.
port=$(docker inspect --format '{{json .HostConfig.PortBindings}}' "$container" | jq -er --arg key "$internal_port/tcp" '.[$key] | select(length == 1 and .[0].HostIp == "127.0.0.1") | .[0].HostPort | select(test("^[0-9]+$"))')
docker logs --since 10m --tail 100 "$container" >".uptime/$service-$incident.log" 2>&1
if command -v journalctl >/dev/null; then
  journalctl -u caddy --since "10 minutes ago" --lines=250 --no-pager | grep -F "127.0.0.1:$port" >".uptime/$service-$incident.proxy.log" || true
fi
local_page=$(curl -fsS --max-time 8 "http://127.0.0.1:$port$path") || local_page=""
if [[ $local_page == *"$marker"* ]]; then
  echo "The local frontend is healthy. Inspect the loaded public proxy route."
  exit 0
fi
[[ $action == recover ]] || { echo "Local frontend failed its check."; exit 1; }
# Use this deployment's running API proxy as a dependency check.
proxy=$(docker ps -q --filter "label=com.docker.compose.project=compass" --filter "label=com.docker.compose.service=api-proxy")
[[ $proxy =~ ^[a-f0-9]+$ ]]
api=$(docker port "$proxy" 8080/tcp)
[[ $api =~ ^127\.0\.0\.1:[0-9]+$ ]]
curl -fsS --max-time 12 "http://$api/api/health" | jq -e '.status == "ok"' >/dev/null
stamp=".uptime/$service.last"
if [[ -e ".uptime/$service-$incident.attempt" ]] || [[ -e "$stamp" && $(( $(date +%s) - $(stat -c '%Y' "$stamp") )) -lt 1800 ]]; then
  echo "Already attempted recovery, or a repair recurred within 30 minutes."; exit 1
fi
state=$(docker inspect --format '{{.State.Status}}' "$container")
case "$state" in
  exited|created) command=start ;;
  running) command=restart ;;
  *) echo "Container state requires investigation: $state"; exit 1 ;;
esac
touch "$stamp" ".uptime/$service-$incident.attempt"
docker "$command" "$container" >/dev/null
echo "Applied one $command to $service using its existing image."
