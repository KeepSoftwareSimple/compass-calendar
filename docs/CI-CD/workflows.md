# Workflows

Compass uses GitHub Actions for continuous integration, Docker Hub for image distribution, and a VPS for staging.

| Workflow | Trigger | Purpose |
|---|---|---|
| Unit (`test-unit.yml`) | Push / PR / merge_group to `main` | Runs `static` (lint, knip, type-check) and unit tests. PRs run only the packages they touched (`packages/core`, root `package.json` / `bun.lock` / `tsconfig*` still turn every leg on). Boot-size runs only when `detect-code-changes.sh` sets `static_web`. Merge queue and `main` always run every leg. |
| E2E (`test-e2e.yml`) | Push / PR / merge_group to `main` | Playwright e2e in five shards behind one required `e2e` gate (PRs that touch only docs, only `apps/booking-web/**`, or only `packages/backend` / `packages/sync` / `packages/scripts`, skip the shards; merge queue and `main` always run them) |
| Repository boundary (`test-repository-boundary.yml`) | PR / merge_group / push to `main` | Ubuntu job `repository-boundary`. Fails if Swift sources or Mac runner jobs reappear in this repo. |
| CodeQL (`codeql.yml`) | PR / merge_group / push to `main` | `actions` + `javascript-typescript` on Ubuntu. |
| Performance budget | Push to `main` (web/core/lock/budget), nightly schedule, `workflow_dispatch`; PR only when `.github/perf/**` or the workflow file changes | Lighthouse budget (not a required merge check). Desktop script transfer is calibrated to 1,060 KB as of 2026-09-07 (main measured 1,034,338 bytes). |
| Error autofix (`error-autofix.yml`) | `posthog[bot]` issue opened/reopened, hourly sweep, `workflow_dispatch` | Governed Routine: triage or fix PostHog error issues; sweep re-enters missed recurrences |
| Error autofix post-deploy (`error-autofix-postdeploy.yml`) | `Release on main` completed | Notifies Discord/GitHub of autofix release outcome |
| Agent review (`agent-review.yml`) | `workflow_dispatch` only (parked). Kill switch `AGENT_REVIEW_ENABLED` still in the job `if:`. Restore `pull_request` types to turn it on. | Independent read-only diff review posted as a PR comment (not a required check) |
| Agent loop (`agent-loop.yml`) | `workflow_dispatch` / hourly cron / `agent-automerge` labeled or merged; `Release on main` smokes only | Governed Routine: next milestone WP → Cursor API → merge-guard → merge queue → staging smoke |
| Release on main | Push to `main` | Auto-increments patch version, publishes Docker images, then deploys staging |
| Publish Docker images | Reusable workflow / manual dispatch / manual `v*.*.*` tag push | Builds and pushes Docker images only |
| Deploy staging | Reusable workflow / manual dispatch | Pulls published images on staging, restarts the stack, then runs deploy health checks |
| Deploy production | On-demand dispatch | Deploys a release tag to production, then runs cloud deploy health checks |
| Deploy health check | Reusable workflow | Validates the deployed staging stack and alerts Discord on failure |
| Sync docs to compass-docs | Push to `main` touching `docs/**` | Mirrors this `docs/` directory, except `docs/internal/`, to docs.compasscalendar.com |
| Live provider smoke (`live-provider-smoke.yml`) | Nightly schedule / `workflow_dispatch` only (never on PRs) | Live adapter contract against `compass-smoke` test calendars |

Error autofix is a governed Routine. Kill switch
(`ERROR_AUTOFIX_ENABLED`) and mode (`AUTOFIX_MODE`) stay as repo variables.

Agent loop is a governed Routine. Kill switch (`AGENT_LOOP_ENABLED`) stays a repo variable (default off).
Ordered queue: `AGENT_LOOP_MILESTONES` (empty idles). Two launch paths:
hourly/`workflow_dispatch` kick, and `launch-next` on automerge merge.
`post-deploy` smokes only.

---

## Dependency maintenance

Dependabot opens weekly Bun and GitHub Actions updates. Bun groups cover
packages that need to move together. Each other version update gets its own
PR, up to five open Bun version PRs. Security updates have a separate queue.

The daily **Compass dependency maintenance** Codex automation checks
[open Dependabot alerts](https://github.com/KeepSoftwareSimple/compass-calendar/security/dependabot),
runs `bun audit --json` against current `main`, and triages open update PRs.
It prioritizes confirmed advisories and opens a focused patch PR if Dependabot
has no suitable update. For passing updates it verifies the diff, including
manifest and lockfile consistency, and submits through the normal merge queue.
For failing updates it checks the same tests on the base commit and prepares
the required migration in a focused PR. Link superseded bot PRs to their
replacement PR or a tracking issue so the work is picked up on the next run.
Record evidence and any decision needed on the relevant PR or issue.

## Unit workflow

Source: [`.github/workflows/test-unit.yml`](../../.github/workflows/test-unit.yml)

`static` (lint, knip, and type-check as separate steps) and each `unit-leg`
carry a 10-minute job timeout. A rollup `unit` job requires every leg, so
the ruleset needs only `static`, `unit`, and `e2e`; legs can change without
touching branch protection. Unit test-run steps are separately capped
at 5 minutes each, leaving headroom for checkout, setup-bun, cache, and
install. These bound a hung job to a fixed, small window instead of
GitHub's 360-minute default. GitHub Actions has no native way to give
several built-in action steps (`checkout`, `setup-bun`, `cache`) one
shared budget without reimplementing them by hand, so the job-level
timeout is the practical equivalent.

Jobs that only run Bun do not install Node. `unit (web, 1)` and
`unit (web, 2)` each cover half the web suite. CI uses `WEB_TEST_SHARDS=6`
with `WEB_TEST_SHARD_INDEX=1,2,3` and `4,5,6` so each leg runs three sequential
processes (a 111-file process on four shards exceeded the 5 GB RSS guard).
Local `bun test:web` still runs every shard sequentially.
`WEB_TEST_SHARDS=2 WEB_TEST_SHARD_INDEX=2 bun test:web` still runs only
the second half.

On pull requests, `detect-code-changes.sh` also emits per-package outputs
(`core`, `web`, `backend`, `sync`, `scripts`), plus `static_web` (boot gzip delta vs `main`). A backend-only PR still runs `static` and the
backend leg, and skips the web runners, boot bundle check. Changes under
`packages/core`, or to root `package.json`, `bun.lock`, or
`tsconfig*.json`, turn every leg on. Path routing is summarized in
`.github/scripts/detect-code-changes.sh`. `merge_group` and push to `main`
always run every leg.

**Known flakiness**: a job can occasionally hang for several minutes on
runner/network flakiness unrelated to the diff, while the identical job on
the identical commit in a parallel run passes quickly. If a check looks
stuck well past its normal duration, cancel and rerun just that job rather
than investigating the diff first:

```bash
gh run cancel <run-id>
gh run rerun <run-id> --failed
```

## Release Flow

Every PR merge to `main` triggers a fully automated chain:

```
PR merged to main
  └─► release-on-main.yml
        ├─► tag-release             — reads latest tag, pushes v1.2.X+1
        ├─► publish-docker-images   — builds and pushes Docker Hub images
        └─► deploy-staging          — SSHes into VPS, runs ./compass update
              ├─► staging-cloud deploy health check
              └─► staging-selfhosted deploy health check
```

The automatic path calls reusable workflows directly. It uses `GITHUB_TOKEN` to
push the git tag, then passes that tag to the publish and deploy workflows. It
does not rely on the workflow-created tag push to trigger another workflow.
The release workflow remains blocked until both staging deploy health checks pass.
If a health check fails, the reusable workflow sends one Discord alert for that
environment with the release tag, run URL, failed check names, and redacted
excerpts.

**Monthly minor/major releases** remain manual: a maintainer pushes a tag like
`v1.3.0` or `v2.0.0`, which skips the bump step and runs
`Publish Docker images`. Staging deploys for manual tags are explicit: run
`Deploy staging` with the existing tag after the images are published.

### Removing a test tag

```sh
git push origin --delete v1.2.3
git tag -d v1.2.3
```

---

## Publish Docker Images

Source: [`.github/workflows/publish-docker-images.yml`](../../.github/workflows/publish-docker-images.yml)

### How it works

1. A semver tag is provided by `release-on-main.yml`, by manual workflow dispatch,
   or by a manually pushed tag matching `v[0-9]+.[0-9]+.[0-9]+`.
2. The workflow strips the `v` prefix and derives two tag aliases:
   - `1.2.3` — exact patch version
   - `1.2` — floating minor alias
3. It builds and pushes three images to [our Docker Hub](https://hub.docker.com/repositories/switchbacktech):
   - `switchbacktech/compass-backend`
   - `switchbacktech/compass-mongo`
   - `switchbacktech/compass-web`
4. Each image gets all three tags: `1.2.3`, `1.2`, and `latest`.

Each `docker/build-push-action` step exports a per-image GitHub Actions
cache (`cache-from`/`cache-to` `type=gha,mode=max`). Bun images copy
`package.json`, `bun.lock`, `bunfig.toml`, `patches/`, and workspace
`package.json` files and run `bun install --frozen-lockfile` before
`COPY . .`. Every `oven/bun:` tag must match the `bun-version` in
`.github/workflows/test-unit.yml` (`packages/scripts/src/testing/check-agent-constraints.ts`).

### Tag pattern rules

Only clean semver tags trigger this workflow from a tag push. Tags with suffixes
(e.g. `v1.2.3-test`) do not match and are safe to push for local testing without
publishing images.

---

## Staging Deploy

Source: [`.github/workflows/deploy-staging.yml`](../../.github/workflows/deploy-staging.yml)

The deploy workflow SSHes into the staging VPS and runs `./compass update`,
which pulls the Docker Hub image tag configured by the staging `compass.yaml` file and
restarts the stack. The workflow accepts a release tag input so the Actions logs
show which release triggered or motivated the deploy.

After each staging environment deploy, `deploy-staging.yml` calls
`deploy-health-check.yml`. The health check SSHes into the same host, verifies
`~/compass`, `./compass status`, bounded Docker Compose logs, service health,
expected Docker image tags, frontend HTML, backend `/health`, and data-service
reachability. The `staging-cloud` profile checks the external MongoDB URI. The
`staging-selfhosted` profile additionally checks MongoDB, SuperTokens, and the
expected Docker volumes inside the self-hosted stack.

Manual staging redeploys do not rebuild images. Run `Deploy staging` with an
existing tag after confirming the desired image tags already exist on Docker Hub.

### Staging booking-web only

Source: [`.github/workflows/deploy-staging-booking-web.yml`](../../.github/workflows/deploy-staging-booking-web.yml)

Use this when a change touches only `apps/booking-web` (or its static assets)
and you want staging to pick up a new guest container without rebuilding
calendar-web or restarting the full stack.

1. In GitHub Actions, run **Deploy staging booking-web**.
2. Set **tag** to a semver release tag that contains the booking-web change
   (usually the latest `v*.*.*` on `main` after merge).
3. The workflow builds `switchbacktech/compass-booking-web:staging-cloud-<version>`,
   patches `bookingWeb.image` in the existing `~/compass/compass.yaml` on the
   staging VPS, refreshes self-host compose files from `COMPOSE_GIT_REF`, and
   runs `./compass update-booking-web` with the `booking` and `sync` profiles.

The full **Deploy staging** workflow and **Release on main** path are unchanged.
Staging Caddy already routes public `/meet/*` to booking-web; after deploy,
verify the container with `curl http://127.0.0.1:9082/` on the host (or the
port in `bookingWeb.port`) and `curl -I https://staging.compasscalendar.com/meet/`.

Optional GitHub Environment variable on `staging-cloud`: `BOOKING_WEB_PORT`
(default `9082` on the shared VPS; `9081` is compass-static).

### Required secrets and variables

Secrets and variables are split between repository level (shared across workflows) and the `Staging` GitHub Environment (scoped to the deploy job).

**Repository-level** — GitHub → Settings → Secrets and variables → Actions:

| Name | Value |
|---|---|
| `DOCKERHUB_USERNAME` | Docker Hub username for the `switchbacktech` org |
| `DOCKERHUB_TOKEN` | Docker Hub personal access token (Read & Write) |
| `DISCORD_DEPLOY_WEBHOOK_URL` | Discord webhook for deploy health check failure alerts |

**Staging environments** (`staging-cloud`, `staging-selfhosted`) — GitHub → Settings → Environments:

| Secret | Value |
|---|---|
| `SSH_PRIVATE_KEY` | Private key from the deploy keypair |
| `COMPASS_SYNC_TOKEN` | Token for compass sync |
| `GOOGLE_CLIENT_SECRET` | OAuth client secret |
| `MICROSOFT_CLIENT_SECRET` | Entra app client secret |
| `APPLE_SIGNIN_PRIVATE_KEY` | Sign in with Apple `.p8` private key |
| `SYNC_CREDENTIAL_ENCRYPTION_KEY` | 32-byte base64 key for provider credentials at rest (required; the deploy fails without it, generate with `openssl rand -base64 32`) |
| `MONGO_PASSWORD` | MongoDB compass user password |
| `MONGO_REPLICA_SET_KEY` | MongoDB replica set key (`staging-selfhosted`) |
| `MONGO_URI` | Backend MongoDB URI |
| `SUPERTOKENS_KEY` | SuperTokens API key |
| `SUPERTOKENS_POSTGRES_PASSWORD` | SuperTokens PostgreSQL password (`staging-selfhosted`) |
| `SUPERTOKENS_URI` | SuperTokens connection URI |
| `SYNC_INTERNAL_AUTH_TOKEN` | Shared secret between backend and Sync (required) |
| `SYNC_MONGO_URI` | Isolated Sync MongoDB URI (`staging-cloud` / production; selfhosted derives this from `MONGO_PASSWORD`) |

| Variable | Value |
|---|---|
| `SSH_HOST` | VPS IP address or hostname |
| `SSH_USER` | Linux user on the VPS that owns `~/compass` |
| `BACKEND_API_URL` | Staging backend API URL |
| `FRONTEND_URL` | Staging frontend URL |
| `GOOGLE_CLIENT_ID` | OAuth client ID |
| `MICROSOFT_CLIENT_ID` | Entra app client ID |
| `APPLE_SIGNIN_SERVICES_ID` | Sign in with Apple Services ID |
| `APPLE_SIGNIN_TEAM_ID` | Apple Developer team ID |
| `APPLE_SIGNIN_KEY_ID` | Sign in with Apple key ID |
| `COMPOSE_PROFILES` | Compose profiles (`selfhosted` on `staging-selfhosted`; sync is always appended by the deploy) |

---

## Production Deploy

Source: [`.github/workflows/deploy-production.yml`](../../.github/workflows/deploy-production.yml)

Agents decide when to promote a release under [AGENTS.md](../../AGENTS.md).
Confirm the release tag passed staging and check the changes included in it.
Dispatch from `main` and watch that run through its production health check.

```sh
gh workflow run deploy-production.yml --ref main -f tag=v1.2.3
```

Post-deploy smoke from a trusted machine: `.github/scripts/verify-prod.sh v1.2.3`.

One deployer at a time: before dispatching, check `gh run list --workflow deploy-production.yml`
for a running or queued deploy. Deploy the newest staging-verified tag, and batch routine merges.
To deploy a tag older than live production, pass `-f allow_rollback=true`.

Confirm the running version and affected behavior. Record the tag, run link,
outcome, and rollback target on the issue or PR. For a deferred release,
record the condition for deploying and the owner.

The workflow deploys to the GitHub `production` environment through
`_deploy-environment.yml`, builds environment-specific web and booking-web
images tagged `switchbacktech/compass-web:production-<version>` and
`switchbacktech/compass-booking-web:production-<version>`, writes the
`bookingWeb` block into `compass.yaml` (port `BOOKING_WEB_PORT`, default
`9082` on production because `9081` is `compass-static`), starts the
`booking` and `sync` profiles, then runs
`deploy-health-check.yml` with the `cloud` profile. Production is expected to use
external MongoDB and SuperTokens Cloud rather than self-hosted data services.

For cloud web image builds, `_deploy-environment.yml` uses
`.github/docker/Dockerfile.web` so frontend-only cloud config, such as PostHog,
is baked into the bundle without adding cloud-only settings to the self-host
Dockerfile.
