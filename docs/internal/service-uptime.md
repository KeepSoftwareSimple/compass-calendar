# Service uptime

Better Stack monitors production from outside the VPS. The recovery and guest booking workflows run independently of PRs. The startup diagnostic for a dead Meet page compares the public guest route, the host listener on port 9082 and the deployed booking-web container. A production release health check also fetches the shared guest link, its JavaScript bundle, and a fresh one-day window of guest availability. The availability request must return a valid slots array and report bookable; an empty but bookable calendar is healthy. The availability probe does not create bookings. Set `UPTIME_MEET_AVAILABILITY_SLUG` to a dedicated read-only fixture when it differs from the lifecycle test host. The release availability probe prefers this override, then the environment's dedicated `UPTIME_MEET_SLUG`, then an explicitly configured `UPTIME_PUBLIC_MEET_SLUG`, and reports an explicit skip if none is configured. Do not repoint `UPTIME_MEET_SLUG` alone: the mutating lifecycle check also uses that host's paired calendar and guest credentials. A slots GET can reconcile provider availability, so do not frequently probe a real customer's link: repeatedly warming the calendar can mask cold or inactive-user failures. The existing shell check retains its production default. Verify restoration by opening the original shared link signed out and selecting a slot. Use an intentionally enabled monitor slug. A well-formed `bookable: false` response fails the health check as `BOOKING_PROBE_COVERAGE_GAP`: investigate the fixture’s calendar connections, eligibility, settings and service health before drawing an outage conclusion. HTTP failures and malformed payloads fail as `BOOKING_PROBE_FAILED`. An independently healthy guest link may establish broader availability but cannot restore missing dedicated-fixture coverage. Do not switch the check to a real customer’s link to make a release green; restore the authorized test fixture through normal account settings and reconnect if needed. Neither a coverage gap nor an error alone establishes a platform-wide outage. A successful release check is not continuous monitoring or proof that a booking can be confirmed.

## Provision and publish

The production status page is [compass-calendar.betteruptime.com](https://compass-calendar.betteruptime.com/). Its nine external checks run every three minutes. The two callbacks expect HTTP 400 for empty unsigned POST requests. The production web build uses this public origin by default. Set the environment variable `COMPASS_STATUS_PAGE_URL` to override the origin, or to opt another environment in. The terminal uses the public `/index.json` feed and shows a neutral link while status is unavailable.

For the live production account, import existing resources before the first apply. In `ops/uptime`, initialize the team's private Terraform backend, configure `BETTERSTACK_API_TOKEN` privately, and set `TF_VAR_publish_status=true` to retain the published page. Skip resources already listed in `terraform state list`.

```sh
terraform import 'betterstack_monitor.page["Meet"]' 5393987
terraform import 'betterstack_monitor.page["Calendar"]' 5393990
terraform import 'betterstack_monitor.page["API"]' 5393991
terraform import 'betterstack_monitor.page["Homepage"]' 5393992
terraform import 'betterstack_monitor.page["Meet profile"]' 5393993
terraform import 'betterstack_monitor.page["Sign-in"]' 5393996
terraform import 'betterstack_monitor.callback["Billing"]' 5393997
terraform import 'betterstack_monitor.page["Documentation"]' 5393998
terraform import 'betterstack_monitor.callback["Calendar sync"]' 5394000
terraform import betterstack_status_page.compass 285708
```

Check the team's Heartbeats list and import any existing Compass heartbeats by name before applying. Review the plan against the account quota. The company website uses the tenth monitor slot. A standalone pricing-page check is available with `monitor_pricing=true` if another slot becomes available. The Meet monitor uses the public guest slug. Meet profile checks `/api/health`, so no single account's page can take it down. The daily test uses a separate Google-backed account.

Set the three private heartbeat URLs in the deployment host's Compose environment as `UPTIME_BOOKING_HEARTBEAT`, `UPTIME_EMAIL_HEARTBEAT` and `UPTIME_SYNC_HEARTBEAT`. Store the daily test heartbeat separately in the GitHub environment secret `UPTIME_BOOKING_JOURNEY_HEARTBEAT`. After the normal service rollout, verify all four receive live samples before enabling `publish_heartbeats`. Set the incident escalation and recovery windows in Better Stack and verify the primary responder receives the alert during the staging drill.

## Booking-link guarantee evidence

The independent Better Stack checks remain at three minutes under the existing plan.
They cannot observe every one-minute interruption. The staging-cloud VPS also
runs `compass-booking-availability.timer` every 30 seconds to collect supplementary
external-to-production evidence. It samples only the public guest shell and JSON
profile of the dedicated production QA fixture, uses fixed HTTPS GETs,
and never calls `/slots`, creates bookings, touches calendar events or sends alerts.
The enabled profile alone does not prove slots are bookable or a booking can
be confirmed; continue the release/daily guest checks.

The sampler stores per-request UTC start/end, HTTP status and result (no
response bodies) in `/var/lib/compass-booking-availability/samples-YYYY-MM-DD.jsonl`
on staging-cloud, retaining approximately 32 days. `ok` means the sampled
contract passed; `coverage-gap` means the profile is missing, disabled or
conflicting; `probe-failed` means a transport/HTTP/response-contract failure.
Investigate the cause rather than automatically declaring a platform outage.
Staging and production share a VPS provider, so the extra signal is not fully
independent. A missing sample is missing evidence, not proof of an outage or
a recovery. Even adjacent failures do not establish uninterrupted failure or
an exact start/end time. Corroborate with Better Stack incidents, deployment
and recovery timestamps, application/provider logs, and credible reports from
the affected customers. Do not deny a claim solely because these monitors
did not detect it. See the [claim runbook](booking-reliability-guarantee.md).

Set the non-secret staging-cloud environment variable
`UPTIME_PRODUCTION_READONLY_MEET_SLUG` to the same dedicated QA slug as
production's `UPTIME_MEET_AVAILABILITY_SLUG` (never a customer slug).
Only staging-cloud installs the timer during a normal deploy using its existing
SSH authorization. The setup step runs the deterministic sampler tests, verifies
the timer is enabled/active and reads one sanitized sample; its failure is a
warning rather than a barrier to a corrective production release. To investigate
missing coverage, read the existing staging host's `systemctl status
compass-booking-availability.timer` and `journalctl -u
compass-booking-availability.service`, and inspect the relevant case window in
the JSONL files. Do not use a real customer's account as the monitor fixture.
If the dedicated QA slug needs rotation, update both environment variables together; no source change is necessary. To disable this
supplemental check, stop and disable the timer and remove its staging-only
installation step; preserve existing evidence for any open claim.

## Recovery

Use **Recover a monitored frontend** on main with the staging-cloud or production environment. Set `UPTIME_PUBLIC_MEET_SLUG` to the same guest link as the environment’s Meet monitor (production defaults to `tyler`) and the trusted SSH host key in `UPTIME_SSH_KNOWN_HOSTS`. Existing environment SSH credentials are used. An empty incident ID is read-only Meet diagnostics. Container output stays on the host in `~/compass/.uptime`; only the state and bindings appear in Actions.

For webhook-triggered repair, configure a team-scoped incident-read token as `BETTER_STACK_UPTIME_TOKEN` and set `UPTIME_WEB_MONITOR_ID` and `UPTIME_MEET_MONITOR_ID` from the provisioned monitor IDs. Configure an outgoing incident-start webhook with an authenticated GitHub workflow dispatch for `uptime-recovery.yml` on main. Use a dedicated repository credential and configure its authorization header at the provider. The dispatch body is:

```json
{"ref":"main","inputs":{"environment":"production","incident":"$INCIDENT_ID"}}
```

Test with staging monitors mapped only to the staging environment. Set `UPTIME_REPAIRS_ENABLED=true` first in staging, then in production after exercising a stopped container, a healthy local frontend behind a broken route, duplicate delivery, and escalation. The workflow re-reads the incident, checks the public path and API health, and starts or restarts only the matching existing frontend container. It does not act on missing containers, bad routes, unavailable hosts, or shared dependencies. Keep these incidents open for the owner. For a known bad image or proxy change use the existing compatible release rollback after identifying the last healthy version. Never feed a rollback tag or shell command in through the webhook.

## Daily booking

Create a dedicated Google-backed booking host with several free, non-overlapping times in the next week and a guest inbox controlled by the team. Use synthetic account tagging in the existing product configuration. The Playwright check suppresses browser requests to the Compass analytics proxy. Set `UPTIME_MEET_SLUG` to the dedicated test host in each environment. Set these environment secrets in staging-cloud and production for their respective fixtures:

- `UPTIME_GUEST_EMAIL`, the guest address that receives invitations, and `UPTIME_CALENDAR_ID`, the fixture host's destination calendar.
- `UPTIME_HOST_REFRESH_TOKEN` with read access to that calendar. For an isolated staging host grant, set the environment variable `UPTIME_HOST_GOOGLE_CLIENT_ID` and environment secret `UPTIME_HOST_GOOGLE_CLIENT_SECRET` in `staging-cloud`. Issue the refresh token with that client and only the Google Calendar read scope needed to list fixture events. Store the grant directly in GitHub rather than in logs or chat. Configure both client fields together; the existing production and Gmail authorization paths are unchanged.
- `UPTIME_BOOKING_JOURNEY_HEARTBEAT` for that environment.

Set repository variable `UPTIME_GUEST_PROVIDER` to `google` (default) or `resend`.

When it is `google` or unset, set `UPTIME_GUEST_REFRESH_TOKEN` with Gmail read access and use `GOOGLE_CLIENT_ID` (environment variable) and `GOOGLE_CLIENT_SECRET` (secret). The check searches Gmail for the invitation `.ics`.

When it is `resend`, set `UPTIME_GUEST_EMAIL` to an address on the verified inbound domain `mail.compasscalendar.com` (for example `uptime-guest@mail.compasscalendar.com`), store a Resend API key with received-email access in environment secret `UPTIME_RESEND_API_KEY`, and leave `UPTIME_GUEST_REFRESH_TOKEN` unset. The check lists recent mail from the Resend receiving API filtered by that recipient, matches the journey subject prefix (`Compass uptime <uuid>`), and requires a `text/calendar` or `.ics` attachment. `UPTIME_GUEST_REFRESH_TOKEN` is not used for the Resend path.

Run **Guest booking uptime** manually on staging, then production. Check the actual invitation and cancellation on the first run. Enable asynchronous checks after successful staging deployments with repository variable `UPTIME_STAGING_BOOKING=true`. Once both pass, set repository variable `UPTIME_DAILY_BOOKING=true` for the 12:19 UTC daily production run. The workflow fails on missing credentials, a missing invitation, wrong event details, duplicate meetings, a stale reschedule, or a slot that stays occupied. Its cleanup uses the capability of the reservation it just created. If the runner dies before cleanup, use the logged fixture identifier to find the test meeting on the dedicated host and cancel through the host's meeting inbox. Avoid rerunning an ambiguous submission until its reservation has been reconciled.

### Keyless staging mobile proof

Use the manual **Staging mobile booking proof** workflow on main. It has no schedule and never publishes a heartbeat. A default dispatch checks calendar access and reports whether both isolated inboxes are configured. When configured, it checks their read access without creating an event. A skipped inbox check is a coverage gap, not a verified journey. Only set `book=true` after both inbox probes and calendar access are verified.

- Create a dedicated service account in the staging Google Cloud project, with no project roles. Enable the Calendar, IAM Service Account Credentials, and Security Token Service APIs as needed. Use a GitHub OIDC workload identity provider, not a service-account key. Map `google.subject=assertion.sub` and `attribute.repository_id=assertion.repository_id`. Restrict the provider condition to repository ID `697487642`, `assertion.ref == 'refs/heads/main'`, `assertion.environment == 'staging-cloud'`, and `assertion.workflow_ref == 'KeepSoftwareSimple/compass-calendar/.github/workflows/staging-mobile-booking.yml@refs/heads/main'`. Bind only that repository ID principal set to `roles/iam.workloadIdentityUser` on the dedicated identity, using a pool dedicated to this trust. Do not grant domain-wide delegation.
- From the fixture host's Calendar settings, share only the staging destination calendar with the service-account email using **See all event details** (reader). Set `UPTIME_GOOGLE_WIF_PROVIDER` (full provider resource name) and `UPTIME_GOOGLE_SERVICE_ACCOUNT` (email) as staging-cloud variables. Use its existing `UPTIME_CALENDAR_ID` and `UPTIME_MEET_SLUG`.
- Set `UPTIME_MOBILE_GUEST_EMAIL` and `UPTIME_MOBILE_HOST_EMAIL` to distinct, allowlisted test-only addresses on `mail.compasscalendar.com`; the host address must belong to the dedicated fixture host. Set `UPTIME_MOBILE_RESEND_API_KEY` to an isolated Resend receive credential. Do not use a production or shared full-access key. If the provider cannot isolate credentials from production mail, leave the job unconfigured until an isolated inbox is available.

### Mobile proof before a Meet campaign

Run **Guest booking uptime** with `environment=staging-cloud` and `mobile=true` to use a phone viewport and touch input against the dedicated fixture. This manual run does not update the recurring heartbeat. It verifies the real invitation, single host calendar event, reschedule and cancellation from the guest UI. The current automated fixture uses a Google host; a different guest inbox does not prove an Outlook host worked.

Separately run a staging Outlook-host booking on a dedicated test calendar and verify the original invite, destination calendar, and cancellation. For reminder delivery, keep one tagged test booking available until both reminders are due. After moving it, verify the new time and both manage links in each test message, check no reminder sent for the original time, then cancel and check the calendar and slot. Receiving mail-server delivery is not proof of inbox placement. Do not run these tests on a customer's link.
