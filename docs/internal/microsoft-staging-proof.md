# Microsoft staging proof

See [Calendar providers](../features/calendar-providers.md).

Founder proof on staging, 2026-09-11 (#3208): sign in with Microsoft with the
verified badge, calendars connected, an event created in Compass appeared in
Outlook, an edit made in Outlook synced back to Compass after a reload, and a
booking completed through `/meet`. The live smoke (`live-provider-smoke.yml`)
now exercises the Microsoft adapters nightly.

Findings from the first live runs, tracked separately: #3659 (booking
availability did not block a slot occupied on a Microsoft calendar), #3662
(`prompt=select_account consent` is rejected by Microsoft, so connecting a
second Microsoft account fails), and #3664 (the smoke job is green when every
provider is skipped). Exchange aligns recurring occurrences to whole minutes;
`fetchInstanceAt` matches at minute precision for that reason.

Work-tenant proof on staging, 2026-09-15 (#3676): a licensed Exchange Online
test mailbox connected alongside the existing personal Microsoft account.
Compass discovered its primary and `compass-smoke` calendars. An event created
in Compass appeared in Outlook, and an Outlook title edit appeared in Compass
after a reload. Both connections reported healthy. A booking with the work
`compass-smoke` calendar as its destination appeared in Outlook. This mailbox
does not support Teams links; Settings explained that limitation and the
booking completed without a Teams URL.

This proof used the deployed staging OAuth callback and calendar adapters,
instead of the local `microsoft:mint-token --print-only` command. No work-account
token was written to the nightly smoke environment. The personal-account live
smoke also passed on 2026-09-15, with `SMOKE_EXPECTED_PROVIDERS=microsoft` now
required in that environment.
