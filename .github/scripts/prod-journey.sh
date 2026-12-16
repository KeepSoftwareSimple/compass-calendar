#!/usr/bin/env bash
# Manual prod user-journey Playwright run. Disabled until operator secrets exist.
set -euo pipefail

ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
cd "$ROOT"

if [ "${PROD_JOURNEY_VERIFIED_SIGNUP_READY:-}" != "1" ]; then
  echo "::notice::Skipping the production journey until verified disposable accounts can be provisioned. Synthetic password signup alone cannot start a card-free trial."
  exit 0
fi

PROVIDER=${PROD_JOURNEY_PROVIDER:-}
if [ -z "$PROVIDER" ]; then
  echo "::error::PROD_JOURNEY_PROVIDER is unset (expected google, microsoft, or apple)"
  exit 1
fi

PREFIX="PROD_JOURNEY_${PROVIDER^^}_EMAIL"
PASSWORD_KEY="PROD_JOURNEY_${PROVIDER^^}_PASSWORD"
if [ -z "${!PREFIX:-}" ] || [ -z "${!PASSWORD_KEY:-}" ]; then
  echo "::error::Missing ${PREFIX} or ${PASSWORD_KEY} for prod journey leg ${PROVIDER}"
  exit 1
fi

export PROD_JOURNEY_ENABLED=1
export PROD_BASE_URL="${PROD_BASE_URL:-https://compasscalendar.com}"

bunx playwright install chromium
bunx playwright test --config e2e/playwright.prod-journey.config.ts
