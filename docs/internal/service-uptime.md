# Service uptime

Better Stack monitors production from outside the VPS. The recovery and guest booking workflows run independently of PRs. The startup diagnostic for a dead Meet page compares the public guest route, the host listener on port 9082 and the deployed booking-web container. A production release health check also fetches the shared guest link and its JavaScript bundle. Verify restoration by opening the original shared link signed out and selecting a slot.

## Provision and publish

1. In `ops/uptime`, use Terraform with the Compass team's Better Stack API token in `BETTERSTACK_API_TOKEN`. Supply the dedicated booking fixture in `TF_VAR_meet_slug`. Use the team's private Terraform state backend. Run `terraform init`, `terraform plan`, then apply the reviewed plan. The default creates a draft status page. Review the counted resources against the account plan before applying.
2. Confirm each external monitor from its detail page. Healthy callback routes intentionally return 400 to empty unsigned requests. The authenticated product, real Google booking and inbox delivery are exercised separately by the fixture. Set an independent escalation timer to notify the owner if an incident remains open after a repair. Use the provider's confirmation and recovery windows to suppress flapping.
3. Copy the three secret heartbeat URLs for booking processing, email delivery and sync processing into the deploy host's private Compose environment as `UPTIME_BOOKING_HEARTBEAT`, `UPTIME_EMAIL_HEARTBEAT` and `UPTIME_SYNC_HEARTBEAT`. They take effect on service recreation during the normal rollout. Confirm samples arrive on an idle healthy system. Store the daily journey heartbeat separately as the environment secret `UPTIME_BOOKING_JOURNEY_HEARTBEAT`.
4. After seeing live samples, set `publish_status=true` and apply. Verify the public page and its `/index.json` feed, including cross-origin access from the homepage. Set the release environment variable `COMPASS_STATUS_PAGE_URL` to the verified provider HTTPS origin or its configured custom domain. The next web build renders the status links. An unset origin omits the links; an unreachable feed leaves a neutral link.

## Recovery

Use **Recover a monitored frontend** on main with the staging-cloud or production environment. Set `UPTIME_PUBLIC_MEET_SLUG` to the same guest link as the environment’s Meet monitor (production defaults to `tyler`) and the trusted SSH host key in `UPTIME_SSH_KNOWN_HOSTS`. Existing environment SSH credentials are used. An empty incident ID is read-only Meet diagnostics. Container output stays on the host in `~/compass/.uptime`; only the state and bindings appear in Actions.

For webhook-triggered repair, configure a team-scoped incident-read token as `BETTER_STACK_UPTIME_TOKEN` and set `UPTIME_WEB_MONITOR_ID` and `UPTIME_MEET_MONITOR_ID` from the provisioned monitor IDs. Configure an outgoing incident-start webhook with an authenticated GitHub workflow dispatch for `uptime-recovery.yml` on main. Use a dedicated repository credential and configure its authorization header at the provider. The dispatch body is:

```json
{"ref":"main","inputs":{"environment":"production","incident":"$INCIDENT_ID"}}
```

Test with staging monitors mapped only to the staging environment. Set `UPTIME_REPAIRS_ENABLED=true` first in staging, then in production after exercising a stopped container, a healthy local frontend behind a broken route, duplicate delivery, and escalation. The workflow re-reads the incident, checks the public path and API health, and starts or restarts only the matching existing frontend container. It does not act on missing containers, bad routes, unavailable hosts, or shared dependencies. Keep these incidents open for the owner. For a known bad image or proxy change use the existing compatible release rollback after identifying the last healthy version. Never feed a rollback tag or shell command in through the webhook.

## Daily booking

Create a dedicated Google-backed booking host with several free, non-overlapping times in the next week and a Google guest inbox controlled by the team. Use synthetic account tagging in the existing product configuration. The Playwright check suppresses browser requests to the Compass analytics proxy. Set `UPTIME_MEET_SLUG` to the dedicated test host in each environment. Set these environment secrets in staging-cloud and production for their respective fixtures:

- `UPTIME_GUEST_EMAIL`, matching the authenticated guest mailbox, and `UPTIME_CALENDAR_ID`, the fixture host's destination calendar.
- `UPTIME_HOST_REFRESH_TOKEN` with read access to that calendar and `UPTIME_GUEST_REFRESH_TOKEN` with Gmail read access for that inbox. Use the OAuth client configured by `GOOGLE_CLIENT_ID` (environment variable) and `GOOGLE_CLIENT_SECRET` (secret).
- `UPTIME_BOOKING_JOURNEY_HEARTBEAT` for that environment.

Run **Guest booking uptime** manually on staging, then production. Check the actual invitation and cancellation on the first run. Enable asynchronous checks after successful staging deployments with repository variable `UPTIME_STAGING_BOOKING=true`. Once both pass, set repository variable `UPTIME_DAILY_BOOKING=true` for the 12:19 UTC daily production run. The workflow fails on missing credentials, a missing invitation, wrong event details, duplicate meetings, a stale reschedule, or a slot that stays occupied. Its cleanup uses the capability of the reservation it just created. If the runner dies before cleanup, use the logged fixture identifier to find the test meeting on the dedicated host and cancel through the host's meeting inbox. Avoid rerunning an ambiguous submission until its reservation has been reconciled.
