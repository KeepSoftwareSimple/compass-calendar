# Judged fine

Areas a tech-debt sweep examined and deliberately kept, with the reason.
Append only; newest block first. Read this before proposing anything.

An entry closes the question until that code's **behavior** changes. A new
sweep does not re-open one because it would have decided differently, or
because the code still looks the way the entry says it looks. If an entry is
genuinely wrong, say so to the user rather than quietly re-litigating it.

Format: one `##` block per sweep date, one bullet per area, each naming the
reason it stays.

## 2027-01-02

No finding, no PR beyond this record. The 11:00 UTC sweep. Excluding #5973
(the 01-01 sweep's own output), the window is nine merges: #5958, #5974,
#5975, #5976, #5977, #5978, #5979, #5980 and #5981. Gate step 1 was clean on
all three detectors before any diff was read: `bun knip` reports no unused
files or exports (the standing `.css` compiled-extension hint, judged
permanent on 2026-12-25), `bun lint` passes every rule, `bun type-check`
passes. None of the touched files had a `refactor` commit in the last 30 days.

Five of the nine merges (#5976, #5977, #5978, #5979 and #5980) are one
landing-page cluster, four of them on /for/consultants, which is where most
of this run's reading went.

**Examined and left alone.**

- **The consultant fee-table rate captions (#5978 / #5980).** This was the
  run's strongest candidate and it is still a keep. `consultant-fees.ts`
  computes from `STRIPE_PERCENT` 0.029, `STRIPE_FIXED` 0.3, Topmate 0.13,
  TidyCal 0.01 and Calendly 12, while `consultants.html` prints "13%+ of
  session fees" (twice), "$12 billed monthly + Stripe fees", "guest pays 1%
  extra" and "2.9% + 30¢" as prose beside the computed cells. The guard in
  `consultant-fees.test.ts` pins the pre-script static numbers against
  `monthlyFees`, so changing a rate fails that test on the *number* and
  leads the maintainer to update the number while the caption keeps the old
  rate: a row that contradicts its own math on a public comparison page.
  That reads like the `WEEKS_PER_ROW` class, and the 2026-12-26 entry
  already answered it: these are competitor and processor rates cited from
  their pages, not a Compass-owned constant, and they change as one research
  task when Stripe or Calendly change, not when `DISPLAY_PRICE` changes.
  Checked whether the window changed that relationship, because that is the
  only thing that re-opens an entry: it did not. The same four rate
  quotations were already in the page's sources-and-assumptions block on
  12-26; #5978 and #5980 reworded them and moved them next to the cells.
  Prose citation of an external rate, relocated, is not a new owner. Pinning
  the captions would also pin Compass's test suite to Topmate's pricing page.

- **#5975 `"AHAB30"` read as a literal in two places.** `AuthModal.tsx`
  (new this window) and `OfferCheckoutOverlay.tsx` both branch on
  `promo === "AHAB30"` to pick offer copy, while `index.html` and
  `desktop.js` emit it. Producer-and-reader on one string is the #5940
  shape, but the offer is date-gated and self-retiring: `GIFT_ENDS` is
  `new Date(2027, 0, 3)` and `giftOn()` removes the opener, blocks the
  window and drops the pricing line, which agrees with the page's own
  "Expires Jan 2, 2027". The readers keeping their branch after that is
  harmless, since Stripe decides whether the code is still valid. Giving an
  expiring promo a constant is a fix with a shorter life than the code.

- **#5958 `"consultants_meetings"`.** Six occurrences, all inside
  `ad-click.util.ts`, typed as `campaign?: "consultants_meetings"`, so a
  mismatched comparison is a type error rather than a silent divergence. The
  ad that produces the tag is configured at OpenAI, not in the repo, so
  there is no second in-repo owner to drift from.

- **#5958 `guide-campaign.ts` `campaignKeys` vs `ad-click.util.ts`
  `AD_CLICK_PARAMS`.** Four click ids appear in both, and both apply the
  same "exactly one value or ignore it" rule. Different layers and
  different jobs: one decides which params to forward onto a static anchor,
  the other decides which single click to persist for later conversions.
  They would diverge under the next requirement on either side. Shared
  shape, not a shared owner.

- **#5974 annual `$79.99`.** Still no yearly amount on `BILLING_PLAN`, and
  `billing.constants.ts` says the amount lives in Stripe so operators can
  change it without a deploy. Same keep as every prior sweep.

- **#5974's edit to this file.** The `EMAIL_REPLY_TO` entry was rewritten
  rather than left stale when the reply address became `SUPPORT_EMAIL`.
  That is the re-open rule working as intended, not churn.

- **#5981 `grid-event-card-shell.ts`.** A new shared module extracted so
  `TimedEventCard`, `AllDayEventCard` and the drag preview cannot disagree
  on card position, fill vars, focus chrome or title font. This is the
  opposite of a lead: `knip` reports no leftover export, and the file's doc
  comments name the drift each helper prevents.

- **#5980's `BookingSettingsSection.tsx` re-indent.** 617 changed lines under
  a title about landing-page styling, but the diff is one `div` wrapper for
  a min-height layout fix plus its re-indent, with an e2e spec
  (`layout-stability.spec.ts`) added for it. Misfiled under its PR title,
  which is PR hygiene, not code debt. Nothing to fold.

- **`pricing_paid_setup` in `guest-meeting-setup-draft.util.ts`.** The
  reader accepts three paid-setup `from` tags; only `consultants_paid_setup`
  and `homepage_paid_setup` have in-repo producers, and all three arrived
  together in #5927. It looks like a provably dead branch, and it is not
  provable: `from` is a URL parameter, so an email or ad campaign outside
  the repo can emit it. Not admissible as mechanical, and deleting one arm
  of a `||` prevents nothing.

- **Churn-guarded files.** `event-links.util.ts` until 2027-01-27,
  `mystery.js` until 2027-01-24, `meet-landing.copy.ts` and
  `core.constants.ts` (#5875), `copy-static-assets.ts` and
  `service-status.markup.ts` (#5513), `booking.contracts.ts` /
  `booking-operation.record.ts` / `booking-reservation.record.ts` (#5495 /
  #5741), `landing-calendar-open.util.ts` (#5532),
  `landing-pricing-copy.test.ts` (#5487 / #5632). Dead
  `<!-- footer-pirate -->` still waits until 2027-01-12.

- **#5933 offered times vs min notice.** The 12-28 11:00 sweep said to
  escalate if the `BookingPageRecord & { offeredWindows?: ... }` graft is
  still there next week. Still there; still not this run's finding.

A note on the sweep's own behavior, which the skill asks for. PR #5971,
"docs(agents): record the 2027-01-01 tech-debt sweep", is still open. It
records 01-01 as "No finding, no PR beyond this record", while the 01-01
block now in `main`, which shipped with #5973, records the knip finding and
covers a wider window. Two runs on 01-01 each wrote their own `## 2027-01-01`
block, and merging #5971 now would append a second, contradicting one.
It should be closed rather than merged, by a person who can confirm that
reading. This is the twice-daily cadence producing duplicated bookkeeping
rather than duplicated findings, which is the same note the 12-28 11:00 and
01-01 sweeps already made, now with a concrete artifact attached to it.

## 2027-01-01

One finding, shipped as the `knip.json` redundant-entry removal. The daily
01:00 UTC sweep. Excluding #5965 (the 12-31 sweep's own output), the window is
nine merges: #5960, #5961, #5962, #5963 (dependency bumps, not read as leads),
#5966, #5968, #5969, #5970 and #5972. No touched file had a `refactor` commit
in the last 30 days.

Gate step 1 is what produced the finding. `bun knip` grew two new
configuration hints, `Remove redundant pattern from knip.json -> packages/backend
-> entry` and the same for `packages/sync`, both naming `src/app.ts`. #5962
bumped knip 6.52.0 to 6.59.0, and 6.59 reports entry patterns that merely
restate its own defaults. `src/app.ts` matches knip's built-in default entry
pattern, so both packages were pinning an entry knip already had. Removing the
two lines clears both hints and reports no unused file or export; backend's
`app.ts` has no importer at all and is still not flagged, which is the proof
that the default covers it. Verified that `main` is *not* what supplies the
entry: pointing `packages/backend` `main` at a nonexistent file changed
nothing. `bun lint` and `bun type-check` pass.

The mechanism this closes: the sweep's own Gate step 1 depends on knip's
output being quiet enough that a new report stands out. The ledger already
carries one permanent hint exemption (the `.css` compiled-extension hint,
12-25). Letting a second and third accumulate makes every future daily sweep
re-triage known noise, which is how a detector stops detecting.

**Examined and left alone.**

- **#5970 `KEY_ALIASES` vs `ShortcutKeys` `keyAliases`.** The new
  `held-keys.store.ts` carries a 13-entry alias map whose `cmd`, `command` and
  `ctrl` rows restate all three rows of `ShortcutKeys.tsx`. This looks like the
  strongest debt class, a drifted copy of a shared definition, and it is not.
  The two sit at different layers and take different inputs: `ShortcutKeys`
  normalizes author-written `keys` props for display, then hands a canonical
  token down through `ShortcutKeycap`, whose output reaches the store already
  normalized; the store normalizes live `KeyboardEvent.key` values and
  arbitrary chip labels, so it alone needs `" "`, the glyph rows (`⌘`, `⌃`,
  `⇧`, `⌥`, `↵`, `⏎`) and `esc` / `return` / `option`. The store is a strict
  superset, so the maps cannot disagree about matching, only about display.
  Checked every `ShortcutKeys` call site: all pass canonical tokens (`Mod`,
  `Arrow*`, `Enter`, letters, digits) or `KEYMAP` / `APP_SHORTCUT_BINDINGS`
  constants. Nothing writes `cmd`, `esc` or a glyph, so the gap between the
  maps is unreachable today, and the worst case if something did is a literal
  lowercase keycap visible in review, not a hint that silently fails to light.
  Folding them would couple display conveniences to event normalization. Same
  keep as the 12-31 `canScrollHorizontally` / `canScrollVertically` judgment.

- **#5970 `release-to-run.ts` window capture listeners.** Press-to-arm,
  release-to-run duplicates no existing owner; the capture-phase `swallow` and
  the single-armed-action invariant are the point of the file. Load-bearing
  keyboard mess of the kind the skill says to leave absent a real defect.

- **#5968 and #5969 as a pair.** Two same-day fixes on
  `useShiftHoldEventHints.ts` look like churn, but #5969 adds a Space-on-focused-card
  bail to a different branch of the handler than #5968's digit-after-pause
  draft path. Not a sweep lead.

- **#5966 `exitCode ?? 1`.** A one-line correctness fix with the reason in a
  comment. Nothing to fold.

- **#5972 `BetaBadge.tsx` removal.** The file is gone and `knip` reports no
  leftover export or dead import, which is the mechanical confirmation the
  removal was complete.

- **#5933 offered times vs min notice.** The 12-28 11:00 sweep said to
  escalate if the `BookingPageRecord & { offeredWindows?: ... }` graft is
  still there next week. Not this run.

- **The 30-day paid-booking trial duration.** Grant still stamps
  `30 * DAY_MS`; copy still agrees. `meet-landing.copy.ts` is churn-guarded
  (#5875). Same keep as 12-27 through 12-31.

- **Churn-guarded files.** `event-links.util.ts` until 2027-01-27, `mystery.js`
  until 2027-01-24, `meet-landing.copy.ts` and `core.constants.ts` (#5875),
  `copy-static-assets.ts` and `service-status.markup.ts` (#5513),
  `booking.contracts.ts` / `booking-operation.record.ts` /
  `booking-reservation.record.ts` (#5495 / #5741),
  `landing-calendar-open.util.ts` (#5532), `landing-pricing-copy.test.ts`
  (#5487 / #5632). Dead `<!-- footer-pirate -->` still waits until
  2027-01-12.

A note on the sweep's own behavior, which the skill asks for: this finding is
a tooling-hygiene one, not domain debt, and it exists only because a
dependency bump landed in the window. Four of the nine merges were bumps. A
daily cron over a window that is mostly dependency bumps will keep surfacing
hints like this one rather than real debt, and the risk is that a future run
treats a config hint as a license to go looking for something bigger. The
12-28 11:00 note that twice-daily cadence slides the bar still holds.

## 2026-12-31

No finding, no PR beyond this record. The daily 01:00 UTC sweep. Excluding
#5956 (the 12-30 sweep's own output), the window is two merges: #5957 and
#5959. Gate step 1 was clean on all three detectors before any diff was
read: `bun knip` reports no unused files or exports (the standing `.css`
compiled-extension hint, judged permanent on 2026-12-25), `bun lint` passes
every rule, `bun type-check` passes. None of the touched files had a
`refactor` commit in the last 30 days.

**Examined and left alone.**

- **#5959 `PAGE_ZONE` / `PAGE_DWELL_MS` / `LANDING_TIMEOUT_MS`.** Month now
  restates the same three numbers Week already keeps in
  `use-grid-pointer-gestures.ts`. Shared shape, not a shared owner: Week
  pages on an rAF dwell clock and also has a vertical `SCROLL_ZONE`; Month
  pages with `setTimeout` and then `PAGE_DWELL_MS * 2` for later turns.
  Folding the numbers would couple two independently tunable knobs that
  already diverge on mechanism. Same keep as the 2026-11-11
  `SYNC_TOKEN_UNSUPPORTED_RETRY_AFTER_MS` pair.

- **#5959 `canScrollHorizontally` vs `canScrollVertically`.** Horizontal
  asks whether the remaining scroll is in the wheel's direction; vertical
  asks whether any overflow-y scroller exists at all, so reaching the end
  of a scrolling grid does not suddenly turn the month. Different
  predicates on purpose, not a drifted copy of one helper.

- **#5959 Month vs Week pointer layers.** `MonthPointerGestureLayer` and
  `GridPointerGestureLayer` both draw a preview overlay. Week has times and
  column geometry; Month has multi-day bars, transform placement, and
  `EventTitleText`. Same keep as the 2026-12-15
  `session.thisOnly || isModKeyHeld` judgment: three unrelated session
  models, not one owner being re-literalled. `CHIP_INSET = 6` is a floor
  against `px-1.5` cell padding for joined chips that overflow the day;
  `Math.max` already prefers a larger measured inset. Load-bearing pointer
  mess.

- **#5959 `timedEventInterval`.** The drag-layout WeakMap is a new owner,
  and `getActiveTimedDraftDeckLayout` now reads it instead of parsing
  civil days a second time. That is the shape a sweep asks for; nothing to
  do.

- **#5957 iOS 16px field floor.** Production is one unlayered
  `font-size: max(16px, 1em)` rule; the phone spec pins it with
  `MIN_FIELD_FONT_PX`. A test of the owner, not a second owner.

- **#5957 announced-heading ring.** `PUBLIC_BOOKING_HEADING_CLASS` dropped
  the focus ring, and the details and slot headings dropped the same two
  utilities. They cannot share the whole class (text-xl vs text-base).
  Extracting `focus:outline-none` is a two-token repeat. The phone spec
  pins the no-box rule on cancel and reschedule, the pages that open from
  a link.

- **#5933 offered times vs min notice.** The 12-28 11:00 sweep said to
  escalate if the `BookingPageRecord & { offeredWindows?: ... }` graft is
  still there next week. Not this run.

- **The 30-day paid-booking trial duration.** Grant still stamps
  `30 * DAY_MS`; copy still agrees. `meet-landing.copy.ts` is churn-guarded
  (#5875). Same keep as 12-27 through 12-30.

- **Churn-guarded files.** `event-links.util.ts` until 2027-01-27, `mystery.js`
  until 2027-01-24, `meet-landing.copy.ts` and `core.constants.ts` (#5875),
  `copy-static-assets.ts` and `service-status.markup.ts` (#5513),
  `booking.contracts.ts` / `booking-operation.record.ts` /
  `booking-reservation.record.ts` (#5495 / #5741),
  `landing-calendar-open.util.ts` (#5532), `landing-pricing-copy.test.ts`
  (#5487 / #5632). Dead `<!-- footer-pirate -->` still waits until
  2027-01-12.

Three successive 01:00 UTC crons with no admissible finding. That is the
skill's expected result, not a miss. The 12-28 11:00 note that twice-daily
cadence slides the bar still holds; this run did not go looking.

## 2026-12-30

No finding, no PR beyond this record. The daily 01:00 UTC sweep. Excluding
#5955 (the 12-29 sweep's own output), the window is empty: no feature or fix
commits landed on `main` after that ledger. Gate step 1 was clean on all
three detectors before any diff was read: `bun knip` reports no unused files
or exports (the standing `.css` compiled-extension hint, judged permanent on
2026-12-25), `bun lint` passes every rule, `bun type-check` passes.

**Examined and left alone.**

- **No new diffs.** Steps 1 to 3 left nothing. The skill stops here rather
  than re-reading the 12-29 window. An empty window is not a reason to
  reopen judged-fine entries whose behavior has not changed.

- **#5933 offered times vs min notice.** The 12-28 11:00 sweep said to
  escalate if the `BookingPageRecord & { offeredWindows?: ... }` graft is
  still there next week. Not this run.

- **The 30-day paid-booking trial duration.** Grant still stamps
  `30 * DAY_MS`; copy still agrees. `meet-landing.copy.ts` is churn-guarded
  (#5875). Same keep as 12-27 through 12-29.

- **Churn-guarded files.** `event-links.util.ts` until 2027-01-27, `mystery.js`
  until 2027-01-24, `meet-landing.copy.ts` and `core.constants.ts` (#5875),
  `copy-static-assets.ts` and `service-status.markup.ts` (#5513),
  `booking.contracts.ts` / `booking-operation.record.ts` /
  `booking-reservation.record.ts` (#5495 / #5741),
  `landing-calendar-open.util.ts` (#5532), `landing-pricing-copy.test.ts`
  (#5487 / #5632). Dead `<!-- footer-pirate -->` still waits until
  2027-01-12.

Two successive 01:00 UTC crons with no admissible finding. That is the
skill's expected result, not a miss. The 12-28 11:00 note that twice-daily
cadence slides the bar still holds; this run did not go looking.

## 2026-12-29

No finding, no PR beyond this record. The daily 01:00 UTC sweep. Excluding
#5940 (the 12-28 11:00 sweep's own output), the window is 13 merges: #5941,
#5943, #5944, #5945, #5946, #5948, #5947, #5942, #5949, #5950, #5951, #5952,
#5953 and #5954. #5948 is a dependency bump and was not read as a lead. Gate
step 1 was clean on all three detectors before any diff was read: `bun knip`
reports no unused files or exports (the standing `.css` compiled-extension
hint, judged permanent on 2026-12-25), `bun lint` passes every rule, `bun
type-check` passes.

**Examined and left alone.**

- **#5952 book-again URL query params.** `buildBookAgainUrl` writes `type`,
  `name`, and `email` onto the public page URL. `validatePublicBookingSearch`
  already owns that search schema and reads the same keys. This is a new
  producer of an existing contract, not a new reader of a producer's tag.
  Mapper tests pin the writer; booking-web tests pin the reader. Naming the
  keys in core would be a new abstraction over a two-line URL contract that
  already has other `type=` writers (`BookingMeetingTypesField`,
  `MeetPaymentSettings`). Same keep as the 2026-11 two-producer campaign
  judgment that #5940 re-opened only after a *recognizer* landed.

- **`public-booking-search.ts` prefill caps of 256 and 320.** They match
  `GUEST_NAME_MAX_LENGTH` and `GUEST_EMAIL_MAX_LENGTH`, and the guest form
  already imports those owners. The search parser's job is garbage-never-
  throws: an over-long query value drops rather than 500ing the page. That
  is not the stored-record parse path #5741 pinned. A URL sanitizer can
  legitimately stay tighter than the stored bound. Shared number, not a
  shared rule, same as `hostDisplayName` `max(256)` beside guest name on
  2026-12-22.

- **#5953 reschedule reason.** Renamed `BOOKING_CANCEL_REASON_MAX_LENGTH` to
  `BOOKING_GUEST_REASON_MAX_LENGTH` and pointed cancel, reschedule, the
  reservation record, and the operation record at it. That is the owner
  shape. `booking.contracts.ts` and the reservation/operation records are
  churn-guarded (#5495 / #5741).

- **#5943 `EMAIL_SENDER_DISPLAY_NAME`. ** Owner lives in `email.client.ts`.
  Settings `ReflectionEmailPreview` restates `"Compass"` as a mock of the
  From line. Web cannot import the backend module. Drift is cosmetic (a
  preview, not a mailbox). `sender-name.util.test.ts` still uses "Tyler from
  Compass" as a fixture for the helper, not as the product name.

- **#5946 / #5942 `zoneLabel`.** Copied into `ShareTimeZonePicker.tsx` and
  `ShareTimeZonePickerInline.tsx` so the closed-button label does not import
  `BookingTimezoneField` / `TimezoneCombobox` onto the week first-paint
  graph. `formatBookingTimezoneLabel` already owns the same template, but it
  lives next to the combobox. Extracting a third file to remove a two-line
  format string would undo the split or add a file for no failure. Load-
  bearing copy.

- **#5950 phone day view.** `MobileGate` and the game are gone (knip agrees).
  `MobileDayEvents` reads `useDayEventViewModel` and `dayEventQueryRange`
  rather than restating the desktop Day query. "Sign up free" is the same
  CTA family as `AnonymousCalendarRow` and `LocalModeConnectPrompt`, each a
  different sentence. The `stayInMeet` render-time setState keeps a phone
  host on Meet after go-live clears the setup flag; that is a product seam,
  not a leftover.

- **#5941 missing-hour mystery.** `mystery.js` and `mystery.dom.test.js` are
  off limits under the 30-day churn guard (#5817) until 2027-01-24. The
  "30 minutes" copy is a demo slot length, not the paid-booking trial.
  `CIVIL_DAY_US_SPRING_FORWARD_YMD` is a test vector in core, not an owner
  of US DST rules the static script could import.

- **#5944 / #5945 meeting settings essentials height.** Follow-up pair on
  one layout assertion, still being iterated. Load-bearing modal density,
  same keep as earlier settings-layout entries.

- **#5947 one-time link slots refetch.** Skips the slots query after a 410
  so the confirmation page does not flash "Could not load times". One
  consumer, one stale-time constant already in `public-booking.query.ts`.

- **#5951 / #5954 / #5949.** Phone tap targets, meeting-type reorder
  (`moveMeetingType` already goes through `meetingTypesPatch`), and an e2e
  locator split. No second owner.

- **#5933 offered times vs min notice.** The 12-28 11:00 sweep said to
  escalate if the `BookingPageRecord & { offeredWindows?: ... }` graft is
  still there next week. Not this run.

- **The 30-day paid-booking trial duration.** Grant still stamps
  `30 * DAY_MS`; copy still agrees. `meet-landing.copy.ts` is churn-guarded
  (#5875). Same keep as 12-27 and 12-28.

- **Churn-guarded files.** `event-links.util.ts` until 2027-01-27, `mystery.js`
  until 2027-01-24, `meet-landing.copy.ts` and `core.constants.ts` (#5875),
  `copy-static-assets.ts` and `service-status.markup.ts` (#5513),
  `booking.contracts.ts` / `booking-operation.record.ts` /
  `booking-reservation.record.ts` (#5495 / #5741),
  `landing-calendar-open.util.ts` (#5532), `landing-pricing-copy.test.ts`
  (#5487 / #5632). Dead `<!-- footer-pirate -->` still waits until
  2027-01-12.

The 12-28 11:00 sweep already told maintainers the twice-daily cadence is
the bar sliding. This run is the next 01:00 UTC cron after that note, and
it found nothing. That is the skill's expected result, not a miss.

## 2026-12-28 (second sweep)

One finding, shipped as the booking-attribution campaign tag. Excluding #5922
(the 12-28 04:00 sweep's own output), the window is 15 merges: #5921, #5923,
#5924, #5925, #5926, #5927, #5928, #5929, #5930, #5931, #5932, #5933, #5934,
#5935 and #5939. Gate step 1 was clean on all three detectors before any diff
was read: `bun knip` reports no unused files or exports (the standing `.css`
compiled-extension hint, judged permanent on 2026-12-25), `bun lint` passes
every rule, `bun type-check` passes. `bun test:core` has one pre-existing
failure, `configureHttpServer > does not reject a request that exceeds
maxHeadersCount`, which also fails on a clean tree and is not from this window.

#5929 taught `event-links.util.ts` to hide Compass's own "Make your own free
booking page" footer from an event's link list, matching a literal
`utm_campaign=booked_with`. The invite that emits that link builds its URL
from a second literal in `booking-invite-attribution.ts`, the guest-page
footer from a third in `PublicBookingFooter.tsx`. Retagging the campaign would
have returned the ad link to the event form of every booked event with both
sides' tests still green, because each pins its own copy of the string.
`BOOKING_ATTRIBUTION_CAMPAIGN` now owns it, the recognizer is built from it,
and a backend test pins the emitted invite URL against the recognizer.

This re-opens the **#5760 invite-attribution** entry of 2026-11, which judged
the same string and said to leave it. That entry was right about what it saw:
two *producers* writing one campaign name, where a drift is cosmetic because
neither reads the other. #5929 added a *reader* of the producer's output,
which is a different relationship, so the code's behavior changed in the way
the ledger's re-open rule asks for. The earlier reasoning, "a new abstraction
to remove a two-line repeat", no longer holds. Not a re-litigation.

**Examined and left alone.**

- **`sameGridSchedule` (#5926).** A new shared "same place on the calendar"
  rule, already imported by both the week pointer gestures and the month drag
  rather than copied into each. This is the shape a sweep asks for; nothing to
  do.

- **`isUntouchedCreateDraft` / `hasText` (#5931).** Reads as a new DOMParser
  copy next to `descriptionToPlainText`, but it is a *move*: #5931 lifted both
  out of `useDiscardDraftOnOutsideClick.ts` into
  `events/stores/untouched-draft.ts` for a second consumer. Consolidation, not
  duplication. `hasText` and `descriptionToPlainText` answer different
  questions (is there any text, vs flatten to readable text) and would only
  disagree on bare entities like `&nbsp;`, which no producer emits. Leave.

- **Offered times bypassing minimum notice (#5933).** The rule is encoded
  twice: `computeOfferedSlots` omits the check, and `assertSlotAvailable`
  zeroes `minNoticeMs` when `page.offeredWindows` is set. A re-check guard
  mirroring its engine is the normal shape for this, and collapsing the two
  means routing the guard through the slot engine, which is behavior-adjacent
  on a product change that landed today and is still being iterated. The
  `BookingPageRecord & { offeredWindows?: ... }` intersection is part of the
  same unfinished seam. Escalate if it is still grafted on next week; not a
  sweep's call now.

- **#5934 invitation text extraction.** Replaces a tag-stripping regex with
  `HTMLRewriter` in a staging proof script. A hack removed, not one added.

- **#5935 `mapsUrlForLocation` / `openLocationUrl`.** Split so the maps URL
  has one owner and the generic action keeps its meeting-link passthrough; the
  second calls the first. Correct split, not a parallel copy.

- **#5925 / #5931 draft affordances.** `useDragPreviewFill`'s `event ?
  brighten(base) : base` and `GridDraft`'s `draft.kind === "edit" &&
  isEventFormOpen()` are each a one-line condition carrying a documented
  product rule. Nothing to share.

- **#5924 / #5932 / #5939 availability toast.** Copy and scale changes on the
  same toast as #5904 / #5920. Same keep as the 04:00 sweep: the availability
  and booking-link toasts share a shape, not an intent.

- **#5921 homepage paid booking offer.** Routes the offer to setup and pins it
  with an e2e spec. `landing-pricing-copy.test.ts` is churn-guarded
  (#5487 / #5632).

- **Churn-guarded files.** `event-links.util.ts` itself is now sweep-touched:
  **off limits until 2027-01-27**. Also `meet-landing.copy.ts` and
  `core.constants.ts` (#5875), `mystery.js` (#5817), `copy-static-assets.ts`
  and `service-status.markup.ts` (#5513), `booking.contracts.ts`
  (#5495 / #5741), `landing-calendar-open.util.ts` (#5532). Dead
  `<!-- footer-pirate -->` still waits until 2027-01-12.

**For the user: the sweep is running too often.** Two sweeps fired on 12-28,
two on 12-27, two on 12-26, two on 12-25, two on 12-23 and two on 12-22, and
nearly every one shipped a PR. The skill says the expected result is no PR and
that a week with one finding is normal. Twelve sweeps in seven days each
finding exactly one thing is the bar sliding, not Compass carrying a finding a
day: a sweep that runs twice daily reads diffs hours old, which is the
*least* likely place for real debt, and the pressure to return something is
what produced this run's re-open of a 2026-11 entry. The honest fix is the
schedule, not the bar. Consider dropping to one sweep a week.

## 2026-12-28

One finding, shipped as the expired Meet visitor-journey copy compat. Excluding
#5895 and #5896 (the 12-27 01:00 and 11:00 sweeps' own output), the window is
21 merges: #5899, #5901, #5900, #5898, #5897, #5904, #5903, #5905, #5906,
#5908, #5909, #5910, #5911, #5912, #5913, #5914, #5915, #5917, #5916, #5919
and #5920. Gate step 1 was clean on all three detectors before any diff was
read: `bun knip` reports no unused files or exports (the standing `.css`
compiled-extension hint, judged permanent on 2026-12-25), `bun lint` passes
every rule, `bun type-check` passes.

#5903 changed `MEET_FREE_SUMMARY` to "Set up your link before signing up. No
card or trial." #5906 then taught the production visitor journey to accept the
previous string, "Unlimited bookings. No card or trial.", with a comment that
the old copy is "Still served on production until the next production deploy."
Production `/meet` now serves the new sentence. The `.or(legacy)` branch would
have gone green on a production rollback to the old summary. The assertion is
the one-line pin again.

**Examined and left alone.**

- **The 30-day paid-booking trial duration (#5881 / #5887 / #5897).** The grant
  path still stamps `30 * DAY_MS`; Meet landing, Settings, AuthModal, the
  homepage, `/for/consultants` and the go-live step still restate "30 days".
  Copies still agree. The grant is still unnamed. `meet-landing.copy.ts` is
  churn-guarded (#5875). Same keep as 12-27: next sweep if they diverge, or if
  the grant is named.

- **`isWriteLockedAccess` as a permanent `return false` (#5892).** Same keep as
  the 12-27 11:00 sweep. The stub still reserves the seam for paid Meetings
  gating. Unpicking it is still a product decision and a fix larger than the
  latent problem.

- **CheckoutCelebrationModal "Full access to all Compass features."** Sibling
  of #5909's Meetings-only trial copy, and a different sentence with a
  different job (celebration vs ask). Folding it into
  `formatTrialStepWriteLead` would couple those surfaces. The 7-day length is
  already interpolated from `BILLING_PLAN.TRIAL_LENGTH_DAYS`.

- **#5900 booking reconnect email.** Builds `/meetings` from
  `CONFIG.FRONTEND_URL` the same way welcome and billing confirmation do.
  Shared shape, not a second owner of the path. Folding the URL trim into one
  helper is a two-line repeat across packages.

- **#5904 / #5920 share availability.** The header button moved into the
  sidebar icon row. `startPickingAvailability("sidebar")` is the remaining
  source. Availability copy and the booking-link message share a clipboard
  toast shape, not intent.

- **#5905 / #5909 free-calendar copy.** Signup, welcome, TrialStartAsk and
  booking settings now distinguish free Calendar from paid Meetings. Local
  `FREE_CALENDAR_SIGNUP_TERMS` is the owner of the welcome-screen line.

- **#5908 ready-to-send booking message.** One template, one call site, already
  routed through `reportBookingLinkCopied`.

- **#5910 / #5916 preload.** Booking-web landing omits the guest prefetch;
  calendar-web defers phone week-view preload. Different apps, different
  graphs. `inject-module-preloads.ts` is load-bearing boot order.

- **#5912 consultant walkthrough screenshots.** Sample $150 session prices, not
  Compass plan terms. `/for` monthly `$7.99/month` remains pinned.
  `copy-static-assets.ts` is churn-guarded (#5513).

- **Staging subscription / courtesy proof scripts (#5913, #5914, #5917,
  #5911).** Still two different acceptance runs, still being iterated. Same
  keep as 12-27.

- **#5898 guest setup draft flags.** Four storage getters with different
  intent (step, ready-to-publish, paid, Calendly). Shared shape is correct.

- **#5899 / #5901 CI and journey CTA alignment.** Workflow and selector
  updates, same keep as earlier e2e-shard entries.

- **Annual `$79.99`.** Still no yearly amount on `BILLING_PLAN`. Same keep as
  12-18 onward.

- **Churn-guarded files.** `meet-landing.copy.ts` and `core.constants.ts`
  (#5875), `mystery.js` (#5817), `copy-static-assets.ts` and
  `service-status.markup.ts` (#5513), `booking.contracts.ts` (#5495 / #5741),
  `landing-calendar-open.util.ts` (#5532), `landing-pricing-copy.test.ts`
  (#5487 / #5632). Dead `<!-- footer-pirate -->` still waits until
  2027-01-12.

## 2026-12-27 (second sweep)

One finding, shipped as the free-calendar claim on `/for/bujo` and
`/savvycal-alternative`. The routine fired again at 11:00 UTC. Excluding #5895
(the 04:44 sweep's own output), the window is 5 merges: #5890, #5893, #5892,
#5891 and #5894. Gate step 1 was clean on all three detectors before any diff
was read: `bun knip` reports no unused files or exports (the standing `.css`
compiled-extension hint, judged permanent on 2026-12-25), `bun lint` passes
every rule, `bun type-check` passes.

#5892 made Compass Calendar free and swept the trial-then-paid claim out of
nine landing pages, `desktop.js` and `meet-landing.copy.ts`: `calendar.html`
lost "Start 7-day trial", `calendly-alternative.html` and
`tidycal-alternative.html` lost "and the full Compass Calendar", and
`index.html` moved "The full Compass Calendar" from Pro up into the free tier.
Two pages in the sitemap were missed. `bujo.html` still told visitors in four
places, one of them a crawled `FAQPage` JSON-LD answer, that "Syncing Google or
Microsoft calendars needs an account, which starts with a 7-day trial, then
$79.99 a year or $7.99 a month", priced the Compass column of its comparison
table at "$7.99 a month or $79.99 a year, after a 7-day trial", closed with
"Syncing starts a 7-day trial", and summarised the table with "Compass costs
more than Google Calendar, which is free. The plan covers the booking page, the
Sunday reflection and Life view". `savvycal-alternative.html` kept the sibling
pages' deleted sentence as "The paid plan includes Compass Calendar, a full
calendar app". Nothing failed: `landing-bujo.test.ts` pins
`after a ${BILLING_PLAN.TRIAL_LENGTH_DAYS}-day trial`, which the stale price
row satisfied, and `compare-pages.test.ts` only asserts that
`${TRIAL_LENGTH_DAYS}-day` appears somewhere on the page, so both pins went
green while the pages sold a paywall that no longer exists. Static HTML cannot
import core, so the seam is the pin: `landing-bujo.test.ts` now asserts the free
claim and bars the paywalled phrasings outright. The page's surviving 7-day
trial reference is Compass Pro's, which #5892's own wording on
`calendly-alternative.html` keeps.

**Examined and left alone.**

- **`isWriteLockedAccess` as a permanent `return false` (#5892).** The strongest
  structural residual in the window, and deliberately not this sweep's PR. The
  calendar write lock is now dead in production: `useSyncBillingWriteLock` is
  its only non-test writer and computes `locked` from
  `isWriteLockedAccess(access)`, which ignores its argument, so
  `isBillingWriteLocked()` can never read true. That makes
  `isWriteLockedAtIntent()` unreachable at roughly fifteen production call
  sites, seven of them guard expressions in `MonthView.tsx`, plus
  `useGridPointerDraft`, `use-grid-pointer-gestures`, `useMonthEventDrag`,
  `useEditSequenceShortcut`, `useAppShortcut` and the whole body of
  `prompt-shortcut-upgrade.ts`. Eight test files still drive the locked
  behaviour by calling `setBillingWriteLock({ locked: true })` directly, so the
  suite certifies a paywall the product cannot reach. Left alone on three
  grounds: the stub carries an explicit comment reserving the seam for paid
  Compass Meetings gating, which is a live product direction two hours old;
  unpicking it means editing hot pointer and keyboard paths and deleting
  regression tests, which is a fix larger than the latent problem; and whether
  the calendar paywall is gone for good is a product decision, not a sweep's.
  Flagged to the user rather than spent. Revisit if Meetings gating lands
  somewhere else, which would settle that the seam is dead.

- **#5891 OAuth callback loop.** `isProviderAuthCallbackPath` is imported from
  its owning module by both `useLoadProfile` and `ProviderAuthCallback`; the
  new `provider-sign-in-error.store` is a one-writer, one-reader
  `useSyncExternalStore` seam because the login form must outlive the callback
  route's unmount. No second owner, no literal copy.

- **#5894 CalendarSelect hydration.** The loading control reads
  `useCalendarListQuery` state rather than restating a sentinel, and the e2e
  harness waits on the combobox it already queries. A fix with its own test, not
  a lead.

- **#5890 connect button rename.** One label moved into `provider-copy.util.ts`
  and read by both call sites. That is the shared-owner shape, already correct.

- **#5893 e2e shard rebalance.** Workflow config, same keep as #5197 on
  2026-11-09.

- **Churn-guarded files.** `meet-landing.copy.ts` and `core.constants.ts`
  (#5875), `mystery.js` (#5817), `copy-static-assets.ts` and
  `service-status.markup.ts` (#5513), `booking.contracts.ts` (#5495 / #5741),
  `landing-calendar-open.util.ts` (#5532), `landing-pricing-copy.test.ts`
  (#5487 / #5632). Dead `<!-- footer-pirate -->` still waits until 2027-01-12.

## 2026-12-27

One finding, shipped as the Calendly-guide support mailto pin. Excluding
#5875 (the 12-26 11:00 sweep's own output) and #5864 (the 12-26 01:00 pin),
the window is 16 merges: #5873, #5874, #5871, #5876, #5877, #5878, #5879,
#5880, #5882, #5883, #5881, #5885, #5886, #5887, #5888 and #5889. #5873 and
#5874 landed after the 11:00 sweep listed its window as ending at #5872, so
they are included here. Gate step 1 was clean on all three detectors before
any diff was read: `bun knip` reports no unused files or exports (the
standing `.css` compiled-extension hint, judged permanent on 2026-12-25),
`bun lint` passes every rule, `bun type-check` passes.

#5877 added `mailto:tyler@switchback.tech` to `/for/calendly-users`. The
12-26 11:00 sweep had just moved that address into `SUPPORT_EMAIL` in core,
and #5882 then changed the owner to `hello@compasscalendar.com`. Sidebar
sync-error text, the guest report link, the Meetings guarantee, the
data-export note, and Meet landing all followed. The Calendly guide did
not: `calendly-users.test.ts` never mentioned the mailto, so the address
change went green with "Need help switching?" still opening Tyler's old
inbox. Static HTML cannot import core, so the seam is the pin: the href
has to match `SUPPORT_EMAIL`, on this page and on every `/for` page that
offers a mailto.

**Examined and left alone.**

- **`EMAIL_REPLY_TO` is `SUPPORT_EMAIL` (`hello@compasscalendar.com`).**
  Tyler asked on Jan 1, 2027 for replies to Compass mail to go to the
  Compass inbox. The email-client test pins the reply address.

- **The 30-day paid-booking trial duration (#5881 / #5887).** The grant
  path stamps `30 * DAY_MS`; Meet landing, Settings, AuthModal, the
  homepage, and `/for/consultants` restate "30 days" as copy. A leftover
  of the billed-term class, and the copies still agree today. One PR
  budget, and `meet-landing.copy.ts` is churn-guarded (#5875). Next sweep
  if they diverge, or if the grant is named.

- **The 7-day trial-ending notice** (`endsAt - 7 * DAY_MS`). Reminder lead
  time, not `BILLING_PLAN.TRIAL_LENGTH_DAYS` and not the paid-booking
  grant. Shared shape, different intent.

- **Staging courtesy / annual-price proof scripts (#5880, #5883, #5885,
  #5886, #5888).** Still two different acceptance runs, still being
  iterated. The "canonical staging annual Pro price" is a Stripe catalog
  probe for one job, not a yearly amount on `BILLING_PLAN`. Annual
  `$79.99` still has no product owner.

- **#5879 Up Next banner restore.** Puts back `up-next-banner-box.store.ts`
  and the horizontal-center hook that #5870 deleted. Product revert, not
  a sweep lead. The 12-26 entry called #5870 finished cleanup; that
  judgment closed when #5879 changed the behavior.

- **#5871 Safari date favicon.** Same keep as 2026-12-25: `dateFavicon`
  vs homepage calendar pixels share drawing, not intent. Safari needs
  the extra document-head path; folding it into `desktop.js` would not
  fix that.

- **#5873 guest demo link, #5874 / #5878 read-only availability fixture
  and sampler.** Release-health plumbing. The sampler's 30-second window
  is that probe's own budget, not a copy of
  `PUBLIC_BOOKING_READ_TIMEOUT_MS`.

- **#5876 / #5887 / #5889 marketing copy.** Guarantee windows, founder
  note, consultant journey. "12 months", "one continuous minute", "up to
  three" meeting types stay marketing prose, same keep as 12-13 onward.
  `/for` monthly `$7.99/month` remains pinned.

- **Churn-guarded files.** `meet-landing.copy.ts` and
  `core.constants.ts` (#5875), `mystery.js` (#5817),
  `copy-static-assets.ts` and `service-status.markup.ts` (#5513),
  `booking.contracts.ts` (#5495 / #5741),
  `landing-calendar-open.util.ts` (#5532),
  `landing-pricing-copy.test.ts` (#5487 / #5632). Dead
  `<!-- footer-pirate -->` still waits until 2027-01-12.

## 2026-12-26 (second sweep)

One finding, shipped as the support-address owner. The routine fired again at
11:00 UTC. Excluding #5864 (the 01:00 sweep's own output), the window is 17
merges: #5852, #5854, #5855, #5856, #5857, #5858, #5859, #5860, #5861, #5862,
#5865, #5866, #5867, #5868, #5869, #5870 and #5872. The 01:00 entry listed its
window as ending at #5851, so the #5852 to #5862 block that landed on 12-25
between 22:04 and 23:03 had never been read; it is included here. Gate step 1
was clean on all three detectors before any diff was read: `bun knip` reports
no unused files or exports (the standing `.css` compiled-extension hint, judged
permanent on 2026-12-25), `bun lint` passes every rule, `bun type-check`
passes.

`SUPPORT_EMAIL` is declared in `apps/calendar-web/src/auth/providers/connect.util.ts`
and booking-web's `PublicBookingReportProblemLink` already deep-imported it
across the app boundary for its guest "Report a problem" mailto. #5858 then
added `MEET_GUARANTEE_SUPPORT_EMAIL = "tyler@switchback.tech"` as a literal in
`meet-landing.copy.ts`, and `export-user-data.util.ts` already restated the
same address inside the Someday prose. Changing the address at the owner moves
the sidebar sync-error text and the guest report link and leaves the Meetings
booking-link guarantee, its crawled static HTML, and the data-export note on a
dead mailbox. Nothing fails: `render-meet-landing-html.test.ts`,
`e2e/booking/meet-landing.spec.ts` and `export-user-data.util.test.ts` pinned
the literal, so they go green on the stale value and certify the drift. The
guarantee section is the only claim channel for a promise of 12 months of Pro.
The address now lives in `packages/core/src/constants/core.constants.ts`, every
site imports it, and all four pins derive from it.
`MEET_GUARANTEE_SUPPORT_EMAIL` stays as a name so claims can move to their own
mailbox in one line, but it can no longer hold a second copy of the address.

**Examined and left alone.**

- **The two staging proof scripts (#5856, #5865, #5866).** 322 and 355 lines
  side by side in `packages/backend/scripts/` look like the sweep's favourite
  shape, but #5865 already imports `check`, `requireTestKey` and `addMonths`
  from the guarantee script. The rest is two different acceptance runs: Stripe
  test clocks with no Compass account, versus a hosted browser journey on a
  disposable reserved-domain account. Sharing more would couple them.

- **`staging-courtesy-entitlement-proof.yml` path filter.** It omits
  `staging-guarantee-billing-proof.js`, which its script imports the live-key
  guards from, so editing those guards does not re-run the courtesy proof. Real
  and mechanical, but it gates when a one-time acceptance job fires, not any
  product code, and #5866 shows the pair is still being iterated. Logged rather
  than spent as this sweep's one PR; revisit if the pair settles.

- **The two near-identical proof workflows.** Workflow config, same keep as
  #5197 on 2026-11-09. Folding them into a reusable workflow changes CI
  topology for two one-time jobs.

- **`BOOKING_PROBE_FAILED` / `BOOKING_PROBE_COVERAGE_GAP` (#5862).** The shell
  check emits them, `deploy-health-check.test.ts` asserts them, and
  `service-uptime.md` explains them. The test is the pin, and the doc is prose
  about an identifier, same keep as the copy entries from 12-13 onward.

- **Availability-response validity, three times over (#5854, #5855, #5862).**
  The `jq` expression in `deploy-health-check.sh`, `classifyProbe`/`validSlot`
  in `public-booking-readiness.spec.ts`, and the owning Zod contract. A shell
  probe cannot import Zod, and a production probe that parsed with app code
  would stop being an independent check of the wire shape. The e2e probe is
  deliberately looser than the contract: it validates only what a guest needs.
  Tightening it changes what a release failure means.

- **`PUBLIC_BOOKING_READ_TIMEOUT_MS` (#5857).** 8s, with a comment deriving
  "about 26 seconds" from `TRANSIENT_RETRIES` in `public-booking.query.ts`.
  Arithmetic on another module's constant in a comment, not a second owner;
  the timeout abort has no status, so `isTransientError` already routes it
  through that same retry policy. Verified rather than assumed.

- **The inline truncated master in `provider-command.series-following.ts`
  (#5872).** It stopped calling `truncatedSeriesMaster` because it now needs
  rules carrying EXDATEs for days deleted before the split. The cloud path
  keeps the helper and does not need the EXDATEs: a cloud series has no
  provider to reissue it under a new id, so its exceptions stay in Compass's
  own store. Two paths that change for different reasons.

- **`scheduleAlignedToRule` mirroring sync's `scheduleForRulesEdit` (#5867).**
  Web expands through the `alignStartToRule` option `projectSeriesMaterialization`
  already had; sync uses `rrulestr().after()`. Web's 2-year search window could
  in principle disagree with sync's unbounded search for a rule whose first
  match is further out than that, but no recurrence the UI offers reaches it,
  and web cannot import `@sync` (Mongo). Reuse of an existing option, not a new
  copy. Revisit only if the UI gains multi-year intervals.

- **#5870 bottom notice stack.** Deleted `up-next-banner-box.store.ts`,
  `useUpNextBannerHorizontalCenter.ts` and `resolveUpNextBannerClearancePx`,
  and the e2e layout spec with them. Finished cleanup, not a lead; the reset
  registry is clean because `type-check` passes.

- **#5869 X embeds.** `postAge` and the cached post text and timestamps are
  gone now that X's own embed renders each post. `X_MENTIONS_PAGE` and
  `KEEP_POSTS` both read 10 by coincidence: one is X's page size, the other how
  many ids the cache holds. `mystery.js` stays churn-guarded (#5817).

- **#5852 / #5858 landing copy.** "Three meeting types", "five continuous
  minutes", "12 months", "30 days". Marketing prose and guarantee terms, same
  keep as the standing `BOOKING_MAX_MEETING_TYPES` judgment. There is no
  Compass-owned constant for the guarantee's windows; inventing one would
  couple a legal commitment to a code path that does not read it.

- **#5860 / #5861 production visitor guard, #5866 webhook eligibility
  diagnosis, #5868 og image.** E2E guard predicates, one script's diagnostics,
  and a binary asset. No second owner.

- **Churn-guarded files.** `mystery.js` (#5817), `copy-static-assets.ts` and
  `service-status.markup.ts` (#5513), `booking.contracts.ts` (#5495 / #5741),
  `landing-calendar-open.util.ts` (#5532), `landing-pricing-copy.test.ts`
  (#5487 / #5632). Dead `<!-- footer-pirate -->` still waits until 2027-01-12.

- **Pre-existing.** `configureHttpServer > does not reject a request that
  exceeds maxHeadersCount` fails identically on `origin/main`. Not from this
  window.

## 2026-12-26

One finding, shipped as the consultant-page billed-term pin. #5824's
`/for/consultants` page quotes Compass Pro as `$7.99 a month` in the body
(already caught by this file's `a month` regex) and as `$7.99/month` in the
meta description and Open Graph tags, which that regex never sees.
`data-compass-monthly` is already pinned to `BILLING_PLAN.DISPLAY_PRICE`.
Changing the amount would fail the body quotes and the calculator attribute,
then go green with search and social cards still on $7.99. The slash forms
now have to match `formatBillingMoney` and `DISPLAY_PRICE.interval`. The
window after #5818 (the 11:00 sweep's knip cleanup, excluded) is 33 feature
and fix merges: #5819, #5820, #5821, #5822, #5823, #5826, #5827, #5828,
#5829, #5825, #5824, #5830, #5831, #5832, #5837, #5833, #5836, #5838,
#5839, #5835, #5840, #5843, #5842, #5834, #5844, #5841, #5845, #5847,
#5846, #5848, #5849, #5850 and #5851. Gate step 1 was clean on all three
detectors before any diff was read: `bun knip` reports no unused files or
exports (the standing `.css` compiled-extension hint, already judged
permanent on 2026-12-25), `bun lint` passes every rule, `bun type-check`
passes.

**Examined and left alone.**

- **Meet landing billed terms (#5822).** `meet-landing.copy.ts` already
  interpolates `BILLING_PLAN.DISPLAY_PRICE` and `TRIAL_LENGTH_DAYS`. The
  `$7.99 a month` string in `render-meet-landing-html.test.ts` is a pin of
  that interpolated output, not a second owner.

- **Stripe 2.9% + 30¢ and Calendly $12 in `consultant-fees.ts`.** Those
  numbers are competitor and processor rates cited from their pages, not a
  Compass-owned constant. The HTML footnote is the source list; the
  calculator implements those rates. They change when Stripe or Calendly
  change, as one research task, not when `DISPLAY_PRICE` changes.

- **`consultant-fees.dom.test.ts` `$7.99`.** The no-session Compass row is
  the calculator reading `data-compass-monthly` from the HTML fixture. That
  attribute is already pinned. Updating it to a new plan amount fails this
  test until the expected display is updated too.

- **`mystery.js` / `mystery.dom.test.js`.** Off limits under the 30-day
  churn guard (#5817). #5840 (quiz in the mystery window) and #5841 (Live
  from X) added to those files; not a sweep lead.

- **X mentions spend cap.** `X_MONTHLY_POST_CAP` (default 2000) is the
  owner in config. `X_DOLLARS_PER_POST` is the X price used to word the
  alert. Comments that say "$10" are arithmetic on those two, not a second
  owner. Client `POSTS_REFRESH_MS` (30s) and backend `X_MENTIONS_POLL_MS`
  (2 min) are different knobs: how often the toy asks Compass vs how often
  Compass asks X.

- **#5825 `AD_CLICK_OWNER`.** Isolates a click to the account that stored
  it. `AD_CLICK_TTL_MS` (90 days) stays independent of referral 60-day and
  RSVP-observation 90-day windows, same keep as 2026-12-25.

- **#5836 `compass-mark.svg`.** One source for the marketing mark, loaded
  by static HTML and `CompassBrandMark`. `copy-static-assets.ts` is
  churn-guarded (#5513). `dateFavicon` vs homepage calendar pixels stays
  as judged on 2026-12-25.

- **Guest setup flags (#5838, #5850).** `GUEST_MEETING_SETUP_READY_TO_PUBLISH`
  and `GUEST_MEETING_SETUP_PAID_INTENT` are new storage keys with different
  jobs (resume at review vs contextual paid copy). Not copies of each
  other or of the draft schema.

- **#5849 address availability.** A bounded pre-publish read. The 3s
  timeout is this check's own deadline, not a copy of another limiter.

- **#5831 same-day offered times, #5837 selected day across timezone,
  #5839 a/p on 10–12, #5833 wizard headings, #5835 guest price disclosure,
  #5845 meeting names on details, #5847/#5848 payment drafts.** Behavior
  and validation on the publish and guest paths. No second owner of a
  shared constant.

- **"Up to three" meeting types, 24-hour reminder copy, cancellation
  placeholder.** Marketing prose and a field hint, same keep as 12-13
  onward. `BOOKING_MAX_MEETING_TYPES` and
  `BOOKING_CANCELLATION_POLICY_MAX_LENGTH` stay imported at the product
  sites.

- **Copy, pixels, fonts, e2e.** #5819 needle, #5820 sign-up hint, #5821 /
  #5829 staging e2e, #5826 / #5828 / #5832 audience copy, #5827 tap
  wording, #5832 FAQ removal, #5843 heading font, #5842 fee-sources
  toggle, #5834 decorative shadows, #5844 on-demand practice. No second
  owner.

- **#5823 / #5830 / #5851 ad conversion docs and first-host-booking
  qualification.** Analytics and reporting. Click-kind and attribution
  window live in `ad-click.util.ts`, not restated as literals in the
  export path.

- **Billed terms elsewhere.** Homepage, `/calendar`, compare, `/for` body
  quotes, and welcome remain pinned. Annual `$79.99` still has no owner.
  Meet interpolates.

- **Churn-guarded files.** `copy-static-assets.ts` and
  `service-status.markup.ts` (#5513), `booking.contracts.ts` (#5495 /
  #5741), `landing-calendar-open.util.ts` (#5532),
  `landing-pricing-copy.test.ts` (#5487 / #5632). Dead
  `<!-- footer-pirate -->` still waits until 2027-01-12.

## 2026-12-25 (second sweep)

One finding, shipped as the knip entry-pattern cleanup, and it did not come
from the merge window. The routine fired again at 11:00 UTC. The window after
#5817 (the 01:00 sweep's own output, excluded) is **zero merges**: nothing has
landed on `main` since that sweep's own PR, so Gate step 3 left no diff to
read. Gate step 1 is what produced the finding.

`bun knip` has reported three configuration hints for 50 consecutive ledger
entries, and all 50 wrote them off in the same parenthesis: "the same three
standing config hints". They were never examined. Two of them are knip
telling us to delete something: `dev.ts` and `build.ts` were listed as
`apps/booking-web` entry patterns while knip already derives both from
`package.json` scripts (`"dev": "bun run dev.ts"`, `"build": "bun run
build.ts"`). Removing the `entry` array leaves knip reporting no unused files
or exports, so nothing was holding those patterns up.

The mechanism, checked rather than asserted: a knip entry pattern that stops
matching does not fail anything, it prints `Refine knip.json → ... → entry
pattern (no matches)` into the **same** Configuration hints block. Adding a
bogus `does-not-exist.ts` pattern produced a 4-line block whose new line is
visually indistinguishable from the two standing ones. An entry pattern that
silently stops matching changes what knip treats as reachable, which flips
real unused-export reporting in the one detector this skill says cannot
flatter itself, and the sweep had trained itself across 50 entries to skim
that block. The block is now one line, so a new hint doubles it.

**Examined and left alone.**

- **The third hint, `.css` compiled extension excluded.** Not removable the
  way the other two were. It is knip stating a consequence of
  `apps/calendar-web`'s `project` pattern being `src/**/*.{ts,tsx}!`: CSS
  imports are not followed. Silencing it means adding CSS to the project
  patterns, which changes what knip checks and would add noise rather than
  remove it. It is a permanent statement about a deliberate exclusion, not an
  accumulating one.

- **No pin added.** A test that invokes knip and asserts the hint block stays
  short would prevent the noise creeping back, but knip takes seconds to run
  and a new test harness to host one import-free assertion is a fix larger
  than the problem. The block is short enough to read now; that is the
  guard.

- **`--no-config-hints`.** Rejected outright. It would silence the stale
  pattern warning along with the noise, which is the opposite of the finding.

- **The merge window.** Empty. No feature or fix commit to examine, so
  nothing new is owed an entry. Everything merged since #5791 is covered by
  the 2026-12-25 block below.

**Pattern, for the user rather than for a PR.** The 11:00 UTC sweep is
running on an empty or near-empty window as a matter of course now: zero
merges today, two on 12-23, and the 12-19, 12-20 and 12-23 second sweeps all
closed with no finding. The 01:00 run sees the day's merges; the 11:00 run
mostly re-reads the 01:00 run's own output and is excluded from it by Gate
step 3. Today it had literally nothing in window and the only finding came
from the gate, which the 01:00 run could have caught just as well. That is an
argument for one sweep a day, not two.

## 2026-12-25

One finding, shipped as the mystery-box life grid pin. #5808's homepage toy
draws a 52-by-79 week grid and captions it "a 79-year life", while the Life
view, the reflection email, and `life-math.ts` already own `WEEKS_PER_ROW`
and `DEFAULT_LIFESPAN`. The canvas is 364 by 553, which is those numbers
times a 7-pixel cell. `mystery.dom.test.js` asserted the status line against
`LIFE_YEARS` from the same file, so changing the product default would have
left the demo on 79 with a green test. Static HTML and `mystery.js` cannot
import core (they are copied verbatim), so the seam is the pin: `LIFE_YEARS`,
`LIFE_WEEKS_PER_ROW`, the caption, and the canvas size now read the owning
constants back out. The window after #5791 (that sweep's own output,
excluded) is 22 feature and fix merges: #5793, #5794, #5795, #5796, #5797,
#5800, #5801, #5802, #5803, #5798, #5799, #5806, #5805, #5808, #5807,
#5809, #5810, #5812, #5813, #5814, #5816 and #5815. Dep bumps #5785–#5789
and CI #5792 / #5804 skipped. Gate step 1 was clean on all three detectors
before any diff was read: `bun knip` reports no unused files or exports (the
same three standing config hints), `bun lint` passes every rule, `bun
type-check` passes.

**Examined and left alone.**

- **`dateFavicon.ts` beside `PIXELS.calendar` / `DIGITS` / `calendarPixels`
  in `desktop.js`.** #5793 copied the homepage's 16x16 calendar drawing into
  the in-app tab favicon. The grids and digit glyphs still match. Folding
  them needs a shared static module plus a `copy-static-assets.ts` copy
  (churn-guarded, #5513), and the in-app icon is already a different thing:
  it is theme-aware (`dark-abyss` inks the homepage does not have) and
  stamps the day in view. Shared drawing, not shared intent. Touch when a
  redraw actually desyncs them.

- **`weeksLived` in `mystery.js` vs `getCompletedLifeWeeks`.** Core uses
  date-only UTC arithmetic so a completed week is stable across DST. The
  toy subtracts local `Date`s. Changing it would change homepage counts
  around DST. Behavior, not a sweep.

- **Referral "give a month, get a month".** The Stripe coupon is a one-time
  amount-off named for a month of credit. `BILLING_PLAN.DISPLAY_PRICE.interval`
  is independently "month". Shared shape, not shared intent: an annual-only
  plan would not turn the coupon into a year of credit. Copy, not a second
  owner of the interval.

- **`REFERRAL_TTL_MS` (60 days) beside `REFERRAL_CLAIM_WINDOW_MS` (3 days)
  beside `AD_CLICK_TTL_MS` (90 days).** Browser storage for a clicked link,
  how old an account may be to claim, and ad-platform conversion windows.
  They can diverge. Each already lives next to its use.

- **#5813 public Calendly link vs token import.** Both call
  `mapCalendlyImport`. The skip sentence already interpolates
  `BOOKING_MAX_MEETING_TYPES` (#5633). The UI's `/calendly.com/i` check is a
  heuristic for which API to call; the server owns `calendlyProfileSlug`.
  Client error copy matching `LINK_NOT_CALENDLY` is UX, not a schema.

- **#5812 paid sessions / cancellation policy.** `BOOKING_CANCELLATION_POLICY_MAX_LENGTH`
  is imported. "Full refund if you cancel 24 hours ahead." is a placeholder,
  not a second owner of a notice constant. Compass Pro copy names a product,
  not `BILLING_PLAN.DISPLAY_PRICE`.

- **#5814 / #5815 nautical slugs.** `allocateBookingSlug` in core is the
  owner; `nautical-slug.ts` only supplies the word lists. Reserved slugs
  moved to `booking-reserved-slugs.ts` and are imported. `booking.contracts.ts`
  is churn-guarded (#5495 / #5741).

- **#5799 event links.** `getEventLinks` lists every http(s) URL.
  `resolveUpNextJoinUrl` still filters to joinable video meetings via
  `toVirtualMeetingHref`. Shared URL harvest (`urlsFromDescription`),
  different intent. The form field and the up-next card would diverge the
  moment one grows a non-video link.

- **#5806 hidden meeting types.** `BOOKING_MAX_MEETING_TYPES` is imported.
  Meet landing "up to three meeting types" is marketing prose, same keep as
  12-13 onward.

- **#5807 availability click-to-add.** Gesture behavior, not a drifted
  constant.

- **#5810 ad-click attribution.** Click ids and a 90-day TTL are the ad
  platforms' windows, not a copy of the referral 60-day browser TTL.

- **#5794 option symbol, #5793 themed tab favicon, #5795–#5803 homepage
  copy and scroll hint, #5798 month all-day gap, #5805 pixel compass logo,
  #5816 slop.app heading.** Copy, pixels, or layout. No second owner.

- **Billed terms.** Homepage, `/calendar`, compare, `/for`, and welcome
  remain pinned. Annual `$79.99` still has no owner. Did not recur.

- **Churn-guarded files.** `copy-static-assets.ts` and
  `service-status.markup.ts` (#5513), `booking.contracts.ts` (#5495 /
  #5741), `landing-calendar-open.util.ts` (#5532),
  `landing-pricing-copy.test.ts` (#5487 / #5632). Dead
  `<!-- footer-pirate -->` still waits until 2027-01-12.

## 2026-12-24

One finding, shipped as the shared timezone abbreviation
(`formatTimeZoneAbbreviation` in core). `availability-message.ts` (#5779)
reimplemented the short / shortOffset fallback the calendar timezone label
already owned in web, and the two already disagreed on the last fallback
(`shortOffset ?? timeZone` vs `shortOffset ?? short ?? timeZone`). Changing
the picker label would not have failed the paste-message tests. The helper
now lives next to `city-timezone-search`, and the Kolkata pin on
`availability-message.test.ts` reads the abbreviation back out of the
header. The window after #5774 (that sweep's own output, excluded) is 11
merges: #5775, #5776, #5777, #5778, #5779, #5780, #5781, #5782, #5783,
#5784 and #5790. Gate step 1 was clean on all three detectors before any
diff was read: `bun knip` reports no unused files or exports (the same
three standing config hints), `bun lint` passes every rule, `bun
type-check` passes.

**Examined and left alone.**

- **`mergeOfferedWindows` beside `mergeBookingBusyIntervals`.** Same
  half-open merge of overlapping and touching intervals, different types
  (ISO offered windows vs `Date` busy intervals). Busy merge already has a
  parity test with sync's `mergeBusyIntervals`. Offered windows could
  plausibly stay separate when they merely touch (two meeting options) while
  busy times that touch stay one block. Folding them couples two knobs.
  Both already import their owner rather than restating the algorithm at
  call sites.

- **`MAX_OFFERED_WINDOWS = 20` beside `BOOKING_MAX_TIME_OFF_RANGES = 20`.**
  Shared shape, not shared intent: a share a person reads vs date ranges
  with no bookable time. They can diverge. The toast interpolates
  `MAX_OFFERED_WINDOWS`. Docs that say "at most 20" are prose, same keep as
  marketing-prose entries from 12-13 onward.

- **`splitByLocalDay` vs `splitWindowsByDay`.** Message lines vs grid
  clipping to currently visible columns. Shared shape, different intent:
  one is timezone-aware text grouping, the other is layout. Folding couples
  paste format to week/day measurements.

- **`formatRange` vs `getTimesLabel` / `formatMeridiemRangeLabel`.** The
  panel list uses the grid's "6 - 7 AM" card label. The paste message uses
  "6:00 to 7:00 AM" on purpose: it has to read in mail and Slack without
  the calendar's compact card conventions. They would diverge under a
  plausible next requirement (a denser card vs a denser sentence).

- **Billed terms on `/calendar`.** Already pinned by `landing-calendar.test.ts`
  to `BILLING_PLAN.DISPLAY_PRICE` and `TRIAL_LENGTH_DAYS`. #5782 added the
  share-availability section and the `A` key, not a new price quote.
  Annual `$79.99` still has no owner.

- **#5775 month all-day bar colors.** `monthEventCardFill` calls the week's
  `eventCardFill` and `pastEventFill`. No second palette.

- **#5776 month hints in the sidebar.** `MonthDateHints` is gone. The
  shortcut-tip path is the existing sidebar hint line, not a parallel copy.

- **#5777 / #5778 month drafts.** Layout and outline against dark fills.
  Load-bearing grid work. Taste to shrink `month-grid-layout.ts` is not a
  finding.

- **#5790 weekday removal.** `alignStartToRule` mirrors sync's
  `scheduleForRulesEdit` with a comment, the same class as the Swift
  SHA-256 port: two platforms, one rule, pinned by tests rather than a
  shared import (web cannot import the sync scheduler). Not a silent
  literal.

- **#5780 / #5784 one-time offered-times links.** `BookingApi.createOneTimeLink`
  is the existing mint; the availability copy passes `windows`. No second
  URL builder. `useOfferedTimesLink` is eligibility, not a copy of
  `BookingOneTimeLinkButton`.

- **#5781 remote prefetch skip.** The unauthenticated remote prefetch was
  aborting and repeating when auth arrived. A test seam, not an expired
  workaround.

- **Command palette "Share availability".** The palette item, the `?`
  legend, and `shortcuts-catalog.json` all take the label from the same
  registry id. The palette supplies an icon and keywords the legend does
  not need.

- **Churn-guarded files.** `copy-static-assets.ts` and
  `service-status.markup.ts` (#5513), `booking.contracts.ts` (#5495 /
  #5741), `landing-calendar-open.util.ts` (#5532),
  `landing-pricing-copy.test.ts` (#5487 / #5632). Dead
  `<!-- footer-pirate -->` still waits until 2027-01-12.

## 2026-12-23 (second sweep)

No finding, no PR beyond this record. The routine fired again at 11:00 UTC,
ten hours after the 01:09 sweep that recorded #5771. The window after that
record (its own output, excluded) is 2 merges: #5772 and #5773. Gate step 1
was clean on all three detectors before any diff was read: `bun knip` reports
no unused files or exports (the same three standing config hints), `bun lint`
passes every rule, `bun type-check` passes.

**Examined and left alone.**

- **#5772 last-minute reminder copy.** Clarifies that a booking made under an
  hour out gets the invite as its heads-up, across the Meet landing and all
  four `/for` pages. The lead times it quotes (24 hours, an hour) are
  literals in `bookingReminderAt` in `booking-guest-email.ts`, not an
  exported constant, and the `/for` pages are static HTML that cannot import
  one. Pinning prose to a lead time would be a new export plus a build step
  to remove a prose repeat, which is a fix larger than the problem. The PR
  added its own pins instead: `for-audience-pages.test.ts` now asserts
  `/less than an hour (ahead|away)/` and the absence of "before every
  meeting" on every `/for` page, and `render-meet-landing-html.test.ts` does
  the same for the Meet landing. Same keep as the standing marketing-prose
  entries from 12-13 onward.

- **#5773 Mod-drag and drag-preview fill.** The gesture reaches for owning
  modules rather than re-implementing them: `isModKeyHeld` from
  `keyboard-modifiers.util` (whose flags are structural precisely so
  PointerEvent passes without a cast), `isRecurringEvent` from core,
  `eventSchedulesEqual` from core for the toast's hint condition, and
  `ShortcutKeys` for the keycap. The preview fill that Week, Day and Month
  all needed was extracted to `drag-preview-fill.ts` in the same PR rather
  than copied three ways. No drifted copy to name.

- **`session.thisOnly || isModKeyHeld(e)` in three gesture paths.**
  `use-grid-pointer-gestures.ts`, `useMonthEventDrag.ts` and
  `useGridEventEditShortcuts.ts` each read Mod and then call
  `noteModMoveThisOnlyUsed` behind `isRecurringEvent`. Shared shape over
  three unrelated session models (a keyboard nudge with no session, a timed
  pointer gesture, a month drag) and two event types. An abstraction over
  all three to remove a two-line repeat is a loss, and the sites would
  diverge the moment one of them grows a different pickup rule.

- **`mod-move-this-only-hint.ts` as a third learned-once flag.**
  `pointer-hint.storage.ts` already holds a read/write pair for
  `POINTER_HINT_DISMISSED_PERMANENTLY` and `EVENT_JUMP_COACH_LEARNED`. The
  new file is the same four lines against a recurrence key. Folding it into
  the keyboard-only module would couple a recurrence hint to the
  keyboard-only pointer hint's lifecycle, and a generic
  `learnedOnceFlag(key)` factory is a rename for consistency, not a
  correctness or discoverability fix. Checked the one mechanism that would
  have made it admissible: the new key has no
  `resetPointerHintPersistenceForTests` counterpart, but
  `setup/test-lifecycle.ts` already calls `localStorage.clear()` between
  tests, so a flag set by one web test cannot hide the toast hint in a
  later one. No order-dependent failure to prevent.

- **Overlap layout.** `timedPreviewBox` reads the box the overlap layout
  already gave the card and clamps it to the column; it does not change how
  cards are laid out, so no `overlap-scenarios/` case is owed. `bun lint`'s
  agent-constraints check agrees.

**Pattern.** Two merges in ten hours, both of which shipped their own pins
or their own shared helper. #5772 pinned its copy claim in the same PR that
changed it and #5773 extracted `drag-preview-fill.ts` rather than letting
three views copy a fill, which is the authoring habit that leaves a sweep
nothing to do. The second sweep of the day on a two-merge window is the
cheapest possible null result; that is the cadence working, not a gap.

## 2026-12-23

No finding, no PR beyond this record. The daily 01:00 UTC sweep. The window
after #5741 (that sweep's own output, excluded) is 28 merges: #5742, #5743,
#5744, #5745, #5746, #5747, #5748, #5749, #5750, #5751, #5752, #5753, #5754,
#5755, #5756, #5757, #5758, #5759, #5760, #5761, #5763, #5764, #5765, #5766,
#5767, #5768, #5769 and #5770. Gate step 1 was clean on all three detectors
before any diff was read: `bun knip` reports no unused files or exports (the
same three standing config hints), `bun lint` passes every rule, `bun
type-check` passes.

**Examined and left alone.**

- **#5761 `/for` audience pages.** `coaches.html` and `small-businesses.html`
  quote `$7.99 a month`. That looks like the billed-term leftover class, but
  `for-audience-pages.test.ts` already pins every `$… a month` quote on those
  pages to `BILLING_PLAN.DISPLAY_PRICE`. Changing the amount fails the pin.
  `calendly-users.html` and `savvycal-users.html` do not name a monthly
  price. The lesson from the 12-18 through 12-22 leftovers landed in the
  same PR that added the pages. Not a silent pin hole.

- **`up to three meeting types` / `15 minutes to 2 hours` on the new `/for`
  pages and Meet landing.** Marketing prose, not second owners of
  `BOOKING_MAX_MEETING_TYPES` / `BOOKING_DURATION_MINUTES`. Same keep as
  2026-12-13 through 12-22. Meet landing still interpolates `monthlyPrice`
  and `BILLING_PLAN.TRIAL_LENGTH_DAYS`.

- **Annual `$79.99`.** No yearly amount exists on `BILLING_PLAN`. Same keep
  as homepage, bujo, comparison pages, and `/calendar`.

- **#5759 guest connect CTA vs `LocalModeConnectPrompt`.** The new sidebar
  CTA interpolates `welcomeTrialCardTermsLine(trialLengthDays)`. The bottom
  notice still says "Start a free 7-day trial" as its own sentence. That
  number is the same billed term, but the 2026-12-19 entry already examined
  this file for trial copy and kept its named constants as a separate
  surface (a palette item or toast can diverge from the trial ask). The
  notice is a different ask from the terms line, and #5759 changed
  eligibility (the 45s dwell), not the sentence. Re-opening it to
  interpolate the number would be the fifth billed-term leftover in six
  days, against a file a prior sweep already judged. Leave.

- **#5760 invite attribution vs the guest footer.**
  `BOOKING_ATTRIBUTION_URL` is the invite (`utm_medium=invite`).
  `bookingFooterHref` is the page footer (`utm_medium=booking_page`, plus
  `utm_content` for the surface). Same campaign name, different medium, by
  design. There is no owning module for the `(source, campaign)` pair, and
  extracting one for two call sites is a new abstraction to remove a
  two-line repeat. Leave.

- **#5770 product share previews.** Homepage, `/calendar`, comparison pages,
  and the Meet shell each point at their own preview PNG. `copy-static-assets.ts`
  copies the three files from the landing owner list; compare pages pin the
  Meetings URL. `/for` audience pages have `og:title` / `og:description` /
  `og:url` and no `og:image`. Adding a Meetings preview there would change
  how those pages look when shared, which is a product call, not a drifted
  constant. `about.html` still uses `/og-image.png`; that page is not a
  product landing. Churn-guarded: `copy-static-assets.ts` (#5513).

- **#5756 last-seen week.** New snapshot of the calendar list and the week
  that holds "now", keyed on `STORAGE_KEYS.LAST_SEEN_WEEK`. Event and
  calendar reads already import `READ_RETRY_ATTEMPTS` / `isRetryableReadError`
  rather than restating the deploy-restart budget. The 165-line storage
  module is new behavior, not a copy of another cache. Taste to shrink it
  is not a finding.

- **#5748 wait chrome.** `BusyLabel`, `PublicBookingLoadingPirate`, and
  `MeetSettingsLoading` are three different waits (a button label, the
  guest scouting pirate, the host compass). Shared shape, different intent.

- **#5746 OAuth exchange bound / #5758 Meet setup discovery.**
  `OAUTH_EXCHANGE_TIMEOUT_MS` is 60s on the sign-in POST.
  `BookingSettingsSection` waits 60s for the first calendar import, polling
  every 5s. Shared number, different knobs: one aborts a hung token
  exchange, the other stops waiting for CalDAV/Google discovery. Folding
  them would couple two independently tunable budgets.

- **#5767 checkout return.** `meetCheckoutRefetchInterval` and the
  `pollEnded` timer both read `MEET_PAYMENT_POLL_MS`. `3500` is the refetch
  cadence, not a second owner of the 90s window. Status copy lives in
  `meetCheckoutStatusDescription`. No parallel.

- **#5766 Apple CalDAV https.** `assertTrustedCaldavUrl` allows
  `*.icloud.com` over https with no port or userinfo, checked on every hop.
  `CALDAV_ORIGIN` remains the discovery start (`https://caldav.icloud.com`).
  The allowlist is wider than the origin on purpose (partition hosts). New
  security behavior, not a copy.

- **#5749 month all-day range edges.** `toggleMonthRangeEdge` /
  `chooseMonthRangeEdge` are month-grid date strings. Week's edge focus is
  a different draft model. The comment naming the similarity is the
  evidence a later reader needs. Not a shared export being re-implemented.

- **#5768 Compass Meetings rename.** Production TS/HTML/JS no longer
  contains `Compass Meet` as a leftover product name. Copy only.

- **#5751 / #5755 homepage copy.** Hero price line removed; paid-before-book
  is "coming soon" on the homepage and the new `/for` pages. Meet checkout
  and refunds exist for hosts who already take payment; tightening that
  sentence is a product call. Churn-guarded: `landing-pricing-copy.test.ts`
  (#5487 / #5632).

- **CI / ops (#5742, #5747, #5753, #5757, #5763, #5765, #5769).** Workflows,
  sandbox refund proofs, journey coverage, and running the booking web suite
  in required CI. No drifted product constant.

- **Churn-guarded files.** `copy-static-assets.ts` and
  `service-status.markup.ts` (#5513), `booking.contracts.ts` (#5495 / #5741),
  `landing-calendar-open.util.ts` (#5532), `landing-pricing-copy.test.ts`
  (#5487 / #5632). Dead `<!-- footer-pirate -->` still waits until
  2027-01-12.

**Pattern.** The billed-term leftover class that occupied four of the last
five daily sweeps did not recur: #5761 pinned `$7.99 a month` in the same
PR that added the pages. That is the bar holding, not a reason to hunt the
next `$7.99`. This window was 28 merges and the detectors stayed clean.

## 2026-12-22 (second sweep)

One finding, one PR: the guest name, email, and notes bounds that #5740 had
just named on `CreateBookingReservationInputSchema` were still literals on
every other shape that carries the same stored values. The window after the
earlier 2026-12-22 sweep (whose own output, #5726, is excluded) is 17 merges:
#5713, #5724, #5725, #5727, #5728, #5729, #5730, #5731, #5732, #5733, #5734,
#5735, #5736, #5737, #5738, #5739 and #5740. Gate step 1 was clean on all
three detectors before the finding: `bun knip` reports no unused files or
exports (the same three standing config hints), `bun lint` passes every rule,
`bun type-check` passes.

**The finding.** #5740 introduced `GUEST_NAME_MAX_LENGTH` (256),
`GUEST_EMAIL_MAX_LENGTH` (320) and `GUEST_NOTES_MAX_LENGTH` (4000) and pointed
`CreateBookingReservationInputSchema` and the guest form at them, under the
comment "Same shape the guest form and public reservation service enforce."
The accepting end moved; the rest of the path did not. The same stored values
were still bounded by literals on `BookingReservationRecordSchema`,
`CreateBookingOperationRecordSchema`, `EditBookingOperationRecordSchema`,
`PublicGetBookingReservationResponseSchema`,
`PatchBookingReservationInputSchema`, `HostUpcomingBookingReservationSchema`
and `BookingNewMeetingsClaimReservationSchema`. Verified: raising
`GUEST_NAME_MAX_LENGTH` to 512 made the create input accept a 300-character
name while the stored record, the guest's own confirmation response and the
host inbox row each rejected it with "Too big: expected string to have <=256
characters", and `bun test:core` plus `bun test:backend:fast` stayed green, so
nothing caught it. The symptom is a booking taken and then unreadable:
`PublicGetBookingReservationResponseSchema.parse` runs in
`public-booking.service.ts` and again in `public-booking.api.ts`, so the guest's
confirmation page and the host's inbox both fail on a name the product just
accepted. Closed by pointing those seven shapes at the owning constants and
pinning the whole path in `booking-guest-field-bounds.test.ts`, which checks
each field at exactly the maximum and one past it, so a future bump that misses
a site fails there and names it. Behavior preserving: every bound is the same
number it was.

**Examined and left alone.**

- **`BookingGuestRsvpClaimReplySchema.guestName`.** Reachable only through the
  RSVP observation record, which the 2026-11 entry keeps as "the detector's
  output plus identity fields": that name is a provider attendee display name,
  not the guest name the booking path stores. Different source, so it may
  legitimately differ. Left as a literal.

- **`hostDisplayName`, `meetingTypeLabel`, `token`, `eventId`, `cancelToken`.**
  All `max(256)` beside the guest fields, and all different concepts: a host's
  own name, a host-authored label, and opaque identifiers. Shared number, not a
  shared rule. Folding them would couple decisions that change separately.

- **`accountEmail` (`max(320)`) and the `contact` / `event-attendance` email
  bounds.** 320 is the general address limit, not the guest-email rule.
  `GUEST_EMAIL_MAX_LENGTH` is guest-specific and is what `isGuestEmail` checks.
  A shared address primitive is a wider contract decision, not sweep work.

- **The campaign-tag cluster (#5729, #5734, #5737, #5738, #5739).** Five PRs in
  one window on one behavior looks like the churn the guard exists for, but
  #5729 built `guideCampaignHref` plus `guide-campaign.dom.ts` as the owner and
  every later PR reuses it: the HTML pages add `data-guide-campaign` and the
  script tag, and `MeetLandingPage.tsx` imports the function. No second copy of
  the allowlist. Its synthetic `https://compass.invalid` origin is deliberate,
  since the helper only compares origins. Model of reuse, not a lead.

- **#5731 recurrence presets.** `formatBYDAY` sits beside `formatUNTIL` and
  `formatCount` in the same class and follows their shape; the identical
  formatter chain in `toString` and `toRecurrence` predates the PR and is a
  two-line repeat. `recurrence.presets.ts` imports `WEEKDAYS` and
  `WEEKDAY_RRULE_MAP` from the owning constants. `WORK_WEEK` is a Monday-Friday
  product subset and `microsoft-recurrence.ts` is a provider name mapping:
  different intent from the seven-day owner.

- **#5736 unbookable meeting length.** Reads `localTimeToMinutes` from the
  contracts rather than re-deriving minutes. No copy.

- **#5713, #5730, #5733, #5735, #5725, #5728, #5727, #5732, #5724.** Carousel
  markup and CSS, marketing copy alignment, a resumable-draft hint, a timezone
  abbreviation, week-header month naming, series-start projection, a copy-button
  effect, and an analytics counter. No drifted product constant.

**Residual, for a human, not a sweep.** `bun test:core` fails on
`http-server.test.ts` "does not reject a request that exceeds maxHeadersCount"
(expects 200, gets 431). It fails identically on a clean tree at `origin/main`,
so it is not this PR's. This container runs Bun 1.4.5 while the repo pins
1.3.14 (`packageManager`, and `bun-version: 1.3.14` across the workflows), and
1.4.5 enforces `maxHeadersCount`. `bun lint` pins Bun versions in files but
cannot see the runtime it is run under, so a sweep on a newer Bun reads a
green CI suite as red. Worth a decision about whether local runs should pin
the runtime too.

## 2026-12-22

One finding, one PR: #5718's `/calendar` page hardcodes `$7.99/mo` and
`7-day` while `BILLING_PLAN` owns `DISPLAY_PRICE` and `TRIAL_LENGTH_DAYS`.
The window after #5702 (that sweep's own output, excluded) is 20 merges:
#5703, #5704, #5705, #5706, #5709, #5708, #5710, #5707, #5711, #5712,
#5714, #5715, #5716, #5717, #5718, #5719, #5720, #5721, #5722 and #5723.
Gate step 1 was clean on all three detectors before the finding: `bun knip`
reports no unused files or exports (the same three standing config hints),
`bun lint` passes every rule, `bun type-check` passes.

**The finding.** Leftover of the 2026-12-18 homepage / 2026-12-20 comparison
page class. `BILLING_PLAN.DISPLAY_PRICE` (`amount: 799`, `interval: "month"`)
and `TRIAL_LENGTH_DAYS` own the billed monthly term and trial. Meet landing
and AuthModal interpolate. Homepage, bujo, and comparison pages are pinned.
#5706 shipped `/calendar` without a price; #5718 added `$7.99/mo` and
`7-day trial` as literals in `calendar.html`. `landing-calendar.test.ts`
checked canonical URLs and guest/trial hrefs, not the numbers. Verified:
changing `DISPLAY_PRICE.amount` to 999 failed homepage, bujo, and compare
pins, then went green on those after restore, while the unpinned calendar
page would have stayed `$7.99`. Closed by pinning monthly price, interval,
and trial length on `landing-calendar.test.ts`. Did not rework
`landing-pricing-copy.test.ts`. Annual `$79.99` is unpinned: it has no
owner. Behavior preserving: the rendered sentences are unchanged.

**Examined and left alone.**

- **Annual `$79.99`.** No yearly amount exists on `BILLING_PLAN`. Same keep
  as homepage, bujo, and comparison pages.

- **#5704 blank titles.** `EventTitleText` owns the on-screen blank-title
  rule. Remaining `"Untitled event"` strings are accessible names, toasts,
  clipboard, and notifications that still need a spoken name. All-day cards
  already render `event.title` raw (blank stays blank) and put the fallback
  in `aria-label`. Not a second owner of the visible-title policy.

- **#5706 / #5718 practice week and cheat sheet.** `practice-week.ts`
  counts 15-minute quarters; `GRID_TIME_STEP` and
  `GRID_TIMED_EVENT_MIN_DURATION_MINUTES` are the real grid. The demo is a
  pedagogical 9-to-5 week, not a second owner of the snap. Cheat-sheet
  letters (`D`, `W`, `T`, `J`, `K`, `G`, `C`, `Esc`) are marketing prose
  listing a subset, same keep as "up to 3 meeting types". `fifty-two weeks`
  is alt text for a drawing, not `WEEKS_PER_ROW`.

- **#5707 NumberInput retro look.** Style only. `BookingNumberField`
  already wraps `NumberInput`. Not a parallel control.

- **#5708 discard-draft and `/`.** `useMeetingSettingsShortcut` reads
  `MEETING_PAGE_NUDGE_LETTER`. The catalog JSON is the public snapshot the
  fingerprint test already owns. Discard-outside-click is new behavior, not
  a copy of Escape-to-discard.

- **#5709 testimonials, signup count, status.** `quotes.js`
  `QUOTE_INTERVAL_MS = 6000` and `calendar-product.dom.ts` slide rotation
  `6000` are two carousels that can change independently. `SIGNUPS_DELETED_BEFORE_COUNTER = 272`
  is a dated historical bump, not a copy. `MARKETING_STATUS_PAGE_URL` is the
  production public origin; Meet reads `COMPASS_STATUS_PAGE_URL` so a
  deployment without a status page stays quiet. Different intent. Churn
  guard still covers `copy-static-assets.ts` / `service-status.markup.ts`.

- **#5710 month linked hover.** `month-linked-hover.ts` repeats the
  `data-month-interaction-event-id` literal that `MonthGridCell` writes.
  `MONTH_INTERACTION_EVENT_ID_ATTRIBUTE` is the named owner, and drag
  already imports it; the grid still writes the literal. Folding only the
  new hover file would split hover from the cells. The MonthGrid hover test
  fails if cell and hover disagree. Pre-existing literal pattern, not a
  silent pin hole.

- **#5712 Stripe onboarding URL.** Returns `{ url }` and parses it with
  `MeetHostOnboardingResponseSchema`. The schema is the owner. No copy.

- **#5721 lost confirmation retry.** Replays the create once on 502/503/504
  or a network `TypeError`. `retryTransient` retries reads twice on any
  5xx/429. Shared shape, different intent: a booking create is resumed
  server-side, so one replay recovers a lost gateway response without
  turning a 500 into three creates. Leave the narrower retry.

- **#5722 hero `max-width: 34ch`.** Layout only.

- **CI YAML (#5703, #5705, #5711, #5714-#5717, #5719, #5720, #5723).** No
  drifted product constant. `booking-uptime.ts` still compares Google
  attendee emails with `toLowerCase()`; that line predates the window
  (#5488) and is a fixture check against Calendar API, not a Compass
  operator list.

- **`delayDays: 5` vs `TRIAL_LENGTH_DAYS`.** Already refused 2026-12-17.
  Do not fold.

- **Churn-guarded files.** `copy-static-assets.ts` and
  `service-status.markup.ts` (#5513), `booking.contracts.ts` (#5495),
  `landing-calendar-open.util.ts` (#5532), `landing-pricing-copy.test.ts`
  (#5487 / #5632). Dead `<!-- footer-pirate -->` still waits until
  2027-01-12.

## 2026-12-21 (second sweep)

One finding, one PR: #5699's `zoomOpenToEmail` hand-rolls the email fold that
`@core/util/email.util` declares it owns. The routine fired again at 11:00 UTC,
eight hours after the 02:4x sweep that shipped #5698. The window after #5698
(that sweep's own output, excluded) is 3 merges: #5701, #5699 and #5700, 151
added lines in all. `HEAD` equals `origin/main` at a5ef23c, so nothing later
was waiting. Gate step 1 clean on all three detectors: `bun knip` reports no
unused files or exports (the same three standing config hints), `bun lint`
passes every rule, `bun type-check` passes.

**The finding.** `email.util.ts` states the invariant in prose: `normalizeEmail`
is "the one way an email address is folded before it is compared or stored",
because "every comparison has to agree on the same fold or the same person
looks like two", and `emailListIncludes` is the list form of it. The API keys
users by that fold. Five sites import it, and core's own
`synthetic-account.util.ts` routes every address through it. #5699 added a
sixth operator email list (`ZOOM_HOST_EMAILS`) and re-implemented the fold
inline as `entry.trim().toLowerCase() === wanted`. `config.util.ts`
`isBillingBypassed` carries the same hand-rolled copy, and its comment restates
the guarantee by hand rather than citing the owner.

Verified by adding a plus-tag rule to `normalizeEmail` and running
`bun test:backend:fast`: the owner's consumer (the PostHog synthetic-account
test) failed, while `zoom.hosts.test.ts` and the `BILLING_BYPASS_EMAILS` config
tests stayed green as both copies silently stopped matching the same address,
845 pass / 3 fail against a probe. After routing both through
`normalizeEmailOrNull` + `emailListIncludes`: 847 pass / 1 fail, the one being
the legitimate consumer. Closed at both sites. Behavior preserving: the folds
are byte-identical today, including the whitespace-only and absent-address
cases, which `normalizeEmailOrNull` already covers. The `"*"` wildcard is
Zoom-specific intent and stays local to `zoomOpenToEmail`.

**Examined and left alone.**

- **#5700 Better Stack availability.** Reads the feed's own `availability` so
  the landing figure matches the status page a visitor clicks through to, and
  falls back to the daily history only when a monitor lacks the field. New
  behavior, and the fallback is the previous owner of the number, not a second
  copy of it. `downtime` is still reduced even when `availability` is present:
  a handful of array entries, and hoisting it into the fallback branch is
  taste, not debt.

- **#5701 guide campaign attribution.** Drops hardcoded `utm_source` /
  `utm_campaign` from two guide CTAs so an inbound campaign survives the
  click, continuing the `from=` convention #5667 set. Checked for stragglers:
  the remaining `utm_` literals are all genuine external sources (the
  about-page referral to keepsoftwaresimple.com, booking-invite attribution,
  the desktop-reminder and reflection emails, `email-layout.ts`). Internal
  landing navigation carries `from=` only. Not an unfinished cleanup.

- **#5699 host gating, apart from the fold.** `toEmailList` at the config
  boundary already drops blank entries for all six lists, so the
  `ZOOM_HOST_EMAILS` plumbing is the established shape, not a parallel one.
  Keeping the row for a host who already connected is a deliberate
  disconnect affordance, documented in the comment.

- **`isZoomAvailable` still exported** after the controller stopped importing
  it: `zoom.service.ts` uses it internally and `knip` confirms it is consumed.

- **The other email matchers.** `isSyntheticAccountEmail` and
  `isBillingAutomationBypassEmail` layer plus-tag and test-domain rules on top
  of `normalizeEmail` and already import it. Their split is deliberate and
  documented. Not folded.

**Pattern worth naming.** This is the fifth sweep in 58 hours and the third to
fire outside a daily cadence, two of them eight hours apart on 2026-12-21. The
2026-12-20 second sweep already suggested daily at most and the routine has not
changed. Today's two runs each found something, so the bar has held, but both
findings were the same class, and the second existed only because the first
sweep's one-PR budget deferred it. That is the budget working as intended, not
a reason to fire twice a day. The standing suggestion stands: run daily, and
let a deferred finding wait for the next slot.

## 2026-12-21

One finding, one PR: `welcome-sequence.content.ts` `trial-ending-cardless`
hardcodes `$7.99 a month` while `BILLING_PLAN` owns `DISPLAY_PRICE`. The
window after #5685 (that sweep's own output, excluded) is 11 merges: #5697,
#5696, #5695, #5693, #5692, #5694, #5689, #5690, #5688, #5687 and #5686.
Gate step 1 was clean on all three detectors before the finding: `bun knip`
reports no unused files or exports (the same three standing config hints),
`bun lint` passes every rule, `bun type-check` passes.

**The finding.** Leftover of the 2026-12-20 comparison-page class, deferred
then because the budget is one PR. `BILLING_PLAN.DISPLAY_PRICE` (`amount:
799`, `interval: "month"`) owns the billed monthly term. Meet landing
interpolates it. Homepage, bujo, and comparison pages are pinned. The
card-less trial-ending email re-implemented `$7.99 a month` as a literal.
`welcome-sequence.content.test.ts` only checked Settings > Billing links.
Verified: the file can import `BILLING_PLAN` (it is TypeScript, not static
HTML). Closed by interpolating monthly price and interval, and pinning both
on that test file. Annual `$79.99` is unpinned: it has no owner. Behavior
preserving: the rendered sentence is unchanged.

**Examined and left alone.**

- **Annual `$79.99`.** No yearly amount exists on `BILLING_PLAN`. Same keep
  as homepage, bujo, and comparison pages.

- **#5690 quiet-calendar sweep vs `BOOKING_CONFIRMATION_MAX_AGE_MS`.** The
  new worst-age test uses a `30 * 60_000` literal for "booking's 30-minute
  limit". The owner lives in `packages/backend`; sync cannot import it
  without moving a booking-port constant into core. The two knobs are
  independently tunable as long as the inequality holds. Coupling them for
  a test pin is a fix larger than the problem. The `calendar-booking.port.ts`
  comment still says "sweeps every 10 minutes": that rationale is stale
  after the 5-minute push default, but tightening `maxAge` would change
  who is bookable, which is a product call.

- **#5693 Meet landing uptime.** `BOOKING_MONITORS` (`Meet`, `Meet profile`,
  `API`) is a booking-relevant subset of `ops/uptime/main.tf` `local.pages`
  keys, not a second owner of the full catalog. Calendar-web's
  `service-status.markup.ts` is a homepage disclosure; Meet's feed parse is
  a measured record. Shared Better Stack, different intent. "Every 3
  minutes" is marketing prose next to terraform `check_frequency = 180`.
  Churn-guarded: `copy-static-assets.ts` / `service-status.markup.ts`
  (#5513).

- **#5686 on-demand stale refresh.** Complements #5690: guest-path wait
  when staleness is the only issue, vs background sweep cadence. Not a
  copy of a shared definition. `STALE_REFRESH_WAITS_MS` is local to the
  guest loading budget.

- **#5692 transient retries / unbookable recheck.** New guest-path
  behavior. `horizon ?? 60` was already the schema max
  (`BOOKING_MAX_HORIZON_DAYS`); this PR did not introduce it.

- **#5696 loading skeleton.** Composes the month and slot skeletons the
  picker already uses. Not a parallel layout.

- **#5694 meeting-detail rows, #5695 guest placeholder address, #5687 Meet
  app setup entry, #5689 busy-day month click, #5688 pointer pin past the
  grid edge, #5697 journey e2e.** New behavior or copy, not drift.

- **`delayDays: 5` vs `TRIAL_LENGTH_DAYS`.** Already refused 2026-12-17.
  Do not fold.

- **`up to 3 meeting types`.** Marketing prose. Same keep as 2026-12-13
  through 12-20.

- **Churn-guarded files.** `copy-static-assets.ts` and
  `service-status.markup.ts` (#5513), `booking.contracts.ts` (#5495),
  `landing-calendar-open.util.ts` (#5532), `landing-pricing-copy.test.ts`
  (#5487 / #5632). Dead `<!-- footer-pirate -->` still waits until
  2027-01-12.

## 2026-12-20 (second sweep)

No finding, no PR beyond this record. The routine fired again at 11:00 UTC,
eight hours after the 02:42 sweep that shipped #5682. The window after #5682
(that sweep's own output, excluded) is 3 merges: #5684, #5683 and #5681,
39 changed lines in all. `HEAD` equals `origin/main` at 44bc974, so nothing
later was waiting. Gate step 1 clean on all three detectors: `bun knip`
reports no unused files or exports (the same three standing config hints),
`bun lint` passes every rule, `bun type-check` passes.

**Examined and left alone.**

- **#5684 month weekday header clock pin.** Installs
  `MONTH_REFERENCE_CLOCK` (already imported by this spec) so seeded sample
  events cannot raise a banner above the January 2027 grid, and re-reads the
  scroller's top after measuring the header so both reads share one layout.
  A test-determinism fix that removes a real flake source, not a hack. The
  two `grid.evaluate` calls look like one call split in two, but folding
  them back is exactly what the commit undid: the split is the fix.

- **#5683 paid-plan description.** Copy only. `MEET_PRICING_PLANS` and
  `MEET_FAQS` both say "fast calendar" now, and the FAQ still interpolates
  `monthlyPrice` and `BILLING_PLAN.TRIAL_LENGTH_DAYS`, so the terms keep
  their single owner. The new negative assertion on `/Tasks and your/` pins
  the removal rather than a sentence, which is the seam this file already
  uses.

- **#5681 savvycal branding row.** Checked the claim rather than the wording:
  `BookingBrandingSchema` stores `accentColor` and `logo` per booking page,
  `booking-page.repository.ts` saves them on their own route, and no
  subscription or plan check gates either. "Your color and logo, on the free
  plan" is accurate, so this is not an expired condition or a drifted copy.
  Static marketing prose beside the terms `compare-pages.test.ts` now pins.

**Pattern worth naming.** Four sweeps have run in the 34 hours from
2026-12-19 01:26 to 2026-12-20 11:00, two of them outside the 11:00 slot.
Two found something, two found nothing. Merge traffic has not kept pace with
that cadence: this window held 3 commits and 39 lines, all copy and test.
Sweeping faster than code lands does not surface more debt, it only raises
the pressure to lower the bar, which is the 2026-11-02 failure mode. Suggest
the routine run daily at most.

## 2026-12-20

One finding, one PR: #5674's comparison pages hardcode `$7.99` / `7-day` while
`BILLING_PLAN` owns `DISPLAY_PRICE` and `TRIAL_LENGTH_DAYS`. The window after
#5654 (that sweep's own output, excluded) is 25 merges: #5655, #5656, #5657,
#5659, #5660, #5664, #5662, #5665, #5667, #5668, #5669, #5666, #5670, #5647,
#5661, #5672, #5674, #5673, #5675, #5676, #5678, #5677, #5679, #5680 and
#5638. Skipped dep bumps 5592-5596, 5658. Gate step 1 was clean on all three
detectors before the finding: `bun knip` reports no unused files or exports
(the same three standing config hints), `bun lint` passes every rule, `bun
type-check` passes.

**The finding.** `BILLING_PLAN.DISPLAY_PRICE` (`amount: 799`, `interval:
"month"`) and `TRIAL_LENGTH_DAYS` (`7`) own the billed terms. Meet landing
interpolates them (`meet-landing.copy.ts`). Homepage and bujo are pinned by
`landing-pricing-copy.test.ts` and `landing-bujo.test.ts`. #5674 added three
static comparison pages that re-implement the same terms as literals:

- `calendly-alternative.html`: meta, "A lower price" card, paid-plan cell, FAQ
- `savvycal-alternative.html`: meta, "A lower price" card, monthly cell, trial cell
- `tidycal-alternative.html`: paid-plan cell, FAQ

`compare-pages.test.ts` said "honest about prices" and only checked the
"checked December 19, 2026" stamp. Verified by setting `amount: 899` and
`TRIAL_LENGTH_DAYS: 14`: homepage and bujo pins failed; comparison pages
stayed green. Closed by pinning monthly price, interval, and trial length on
`compare-pages.test.ts` (same seam as bujo, not a rework of
`landing-pricing-copy.test.ts`). Values, not sentences. Behavior preserving.

**Examined and left alone.**

- **Annual `$79.99`.** No yearly amount exists on `BILLING_PLAN`. Same keep
  as homepage and bujo.

- **`up to 3 meeting types` / `15 minutes to 2 hours`.** Marketing prose, not
  second owners of `BOOKING_MAX_MEETING_TYPES` / `BOOKING_DURATION_MINUTES`.
  Same keep as 2026-12-13 / 12-17 / 12-18 / 12-19.

- **`delayDays: 5` vs `TRIAL_LENGTH_DAYS`.** Already refused 2026-12-17: it
  would pin a relationship the Stripe-subscription step does not have.
  Card-less path now reschedules from `trialEndsAt`. Do not fold.

- **#5638 paid checkout.** `MeetPaymentPriceSchema.min(50)` and
  `BookingHoldPaymentSchema` share bounds because a hold copies the type
  price; stored holds must still parse if the host-facing min rises. Shared
  shape, not shared intent. The `$0.50` error string in
  `MeetPaymentPriceField` is one message; extracting a named min for it is a
  fix larger than the problem.

- **#5675 guest questions.** Host editor and guest form import
  `BOOKING_MAX_GUEST_QUESTIONS`, `BOOKING_GUEST_QUESTION_MAX_LENGTH`, and
  `guestAnswerMaxLength`. No parallel literals.

- **#5676 Zoom.** `CONFERENCE_KIND_LABEL` has no `zoom`; booking copy adds it
  on purpose. Marketing and Meet landing still say Zoom is not supported:
  hosted Compass has no Zoom credentials, and `docs/features/booking.md` does
  not advertise it. Not an expired condition.

- **#5677 branding.** Logo util imports `BOOKING_LOGO_MAX_LENGTH`; color
  schema owns the hex rule. `PICKER_DEFAULT_COLOR` is the picker fallback,
  not a second owner of a stored default.

- **#5666 embed.** One HTML builder (`bookingInlineEmbedHtml`);
  `isFrameableGuestBookingPath` is imported by `serve-web.ts`.
  `GUEST_ACTION_SEGMENTS` is the frameable-path subset, not a copy of
  `BOOKING_RESERVED_SLUGS`.

- **#5664 reserved recipients.** One list in `reserved-recipient.ts`;
  confirmation, dispatch, and the desktop reminder call it. Not a second
  owner.

- **#5678 Resend updates.** Kit lookup then Resend segment; no reserved-list
  copy.

- **#5656 trial at sign-up.** Reads `BILLING_PLAN.TRIAL_LENGTH_DAYS`. The `7
  days` in a comment is the comment, not a second owner.

- **#5660 name-based slug, #5665 prefetch, #5667 `from=`, #5647 Calendly
  days off, #5661 Meet pitch, #5672 Meet drip / ad clicks, #5673 switch-guide
  link, #5679 scroll, #5680 guides hub, #5655 publish-on-signup line, #5662
  staging uptime, #5668 trailing-dot trim.** New behavior or copy, not drift.

- **Churn-guarded files.** `copy-static-assets.ts` and
  `service-status.markup.ts` (#5513), `booking.contracts.ts` (#5495),
  `landing-calendar-open.util.ts` (#5532). `landing-pricing-copy.test.ts`
  (#5487 / #5632) is the prior homepage seam; this PR did not rework it.
  Dead `<!-- footer-pirate -->` still waits until 2027-01-12.

## 2026-12-19 (second sweep)

No finding, no PR beyond this record. The routine fired again at 11:00 UTC,
ten hours after the 01:26 sweep that shipped #5649. The window after #5649
(that sweep's own output, excluded) is 4 merges: #5650, #5651, #5652 and
#5653. Gate step 1 clean on all three detectors: `bun knip` reports no
unused files or exports (the same three standing config hints), `bun lint`
passes every rule, `bun type-check` passes.

**Examined and left alone.**

- **#5651 / #5653 staging Stripe Connect diagnostic.** A matched pair on
  `.github/workflows/_deploy-environment.yml`: 31 lines added at 03:54,
  the same 31 removed at 05:52 once the check had answered.
  `git diff ba42094^ 1aef408` on that file is empty and no
  `Connect read access` reference survives anywhere in `.github/`. This is
  the class-3 expired hack already closed by its author. Nothing left to
  reclaim.

- **#5650 posthog boot errors.** Five lines: a static
  `posthog-js/dist/exception-autocapture` import plus a comment naming why
  the lazy fetch lost errors thrown during boot, and a bootstrap test. The
  comment is the evidence a later reader needs. Leave.

- **#5652 `free trial` to `trial`.** A complete rename, not a partial one:
  `grep -rni "free trial"` over `apps` and `packages` returns nothing
  outside tests. `trialLengthDays` still reads
  `config.billing.trialLengthDays` with the `BILLING_PLAN.TRIAL_LENGTH_DAYS`
  fallback, so no literal was introduced beside the constant that owns it.
  The 47-file spread is tests following the wording, which is the pin
  working.

- **`TRIAL_START_PRIMARY_LABEL` and its same-valued neighbours.**
  `LOCAL_MODE_CONNECT_PROMPT_CONNECT_LABEL`, `useAuthCmdItems`, and
  `prompt-shortcut-upgrade.ts` each spell `"Start trial"` without importing
  the `TrialStartAsk` constant. Four surfaces that currently agree, not one
  owner with three copies: the local-mode prompt already declares its own
  named constant on purpose, and a palette item or toast CTA can plausibly
  diverge from the trial ask's primary button. Marketing prose, not a
  second owner of a value. Same keep as the `up to 3 meeting types` entries.
  Do not fold. Those files are churn-guarded by #5652 regardless.

**Cadence.** Fourteen consecutive daily sweep dates, 2026-12-06 through
2026-12-19, now with two same-day runs twice (12-16 and 12-19). A ten-hour
window of 4 merges cannot hold a week's debt. The gate kept this run cheap,
as designed, but the trigger is still firing well above the weekly-to-
fortnightly cadence `docs/internal/tech-debt-sweep-routine.md` recommends.
Only the owner can change it, in the Claude app that holds the trigger.

## 2026-12-19

One finding, one PR: #5633's Calendly skip summary hardcodes the meeting-type
cap that the import itself reads from `BOOKING_MAX_MEETING_TYPES`. The window
after #5632 (that sweep's own output, excluded) is 15 merges: #5629, #5633,
#5634, #5635, #5636, #5637, #5639, #5641, #5643, #5642, #5640, #5644, #5645,
#5646 and #5648. Gate step 1 was clean on all three detectors before the
finding: `bun knip` reports no unused files or exports (the same three
standing config hints), `bun lint` passes every rule, `bun type-check`
passes. History is 5199 commits, not shallow.

**The finding.** `mapCalendlyImport` slices one-on-one types with
`BOOKING_MAX_MEETING_TYPES`. `calendlyImportPatch` then tells the host why
the rest were skipped with a literal `3`. Changing the constant updates the
slice and the schema max; the host-facing sentence and its test stay on 3
and go green. Same class as yesterday's homepage plan pin and the 2026-11-09
`WEEKS_PER_ROW` finding: one owner, a parallel literal in the same result,
no test that would catch the split. Closed by interpolating the constant
into that sentence and the util test. Values, not marketing prose. Behavior
preserving.

**Examined and left alone.**

- **Homepage and Meet landing `up to 3 meeting types` / `15 minutes to 2
  hours`.** Marketing prose, not second owners of
  `BOOKING_MAX_MEETING_TYPES` / `BOOKING_DURATION_MINUTES`. Same keep as
  2026-12-13 #5520, 2026-12-17, and 2026-12-18. #5635 trimmed homepage copy;
  Meet still interpolates `BILLING_PLAN` for price and trial. Do not fold.

- **Homepage billed terms after #5635.** Still pinned by
  `landing-pricing-copy.test.ts` (#5632). Annual `$79.99` still has no owner.
  File off limits under the churn guard.

- **#5629 search previews.** Calendar, Meet, and the homepage were given
  distinct titles and descriptions on purpose. `MEET_LANDING_OG_TITLE` is
  not a second owner of `MEET_LANDING_HTML_TITLE`. Do not fold.

- **Signed-in redirect script on `/meet` vs the homepage and bujo.** Same
  `hasAuthenticated` / legacy `isGoogleAuthenticated` check, different
  destination (`ROOT_ROUTES.MEETINGS` vs `/week`). Static HTML cannot import
  the Meet renderer. `copy-static-assets.ts` is off limits (#5513). Leave
  both.

- **#5634 `MICROSOFT_OIDC_SCOPES` literals.** `"openid"` / `"profile"` /
  `"email"` / `"offline_access"` are the protocol's names, and the set is
  "what Microsoft omits from the token `scope`", which can diverge from
  `MICROSOFT_SCOPES` when Compass adds a Graph scope. Not a Compass-owned
  number. `PROVIDER_AUTH_SCOPES_REQUIRED.microsoft: []` is load-bearing:
  Microsoft's authorize response has no `scope`.

- **#5641 time-off.** Form helpers in `booking-time-off.ts` vs slot blocking
  in `compute-booking-slots.ts` share dates, not intent. `booking.contracts.ts`
  is off limits (#5495).

- **#5643 Meet app.** `MeetAppView` replaced `MobileMeetView`.
  `isMeetingsPathname` is the `/meetings` check against `ROOT_ROUTES.MEETINGS`.
  Leftover `MOBILE_MEET_*` export names are renaming, not a defect.

- **#5640 / #5644 pointer scheduling.** New grid pointer path restoring
  mouse create/move/resize and drag-to-page. Load-bearing interaction, still
  under fix. Do not tidy.

- **Month view (#5637, #5642, and the 2026-12-18 cluster).** Active product
  iteration. Churn guard. `attach-date-jump-keys.ts` is the month jump
  capture helper, not a second owner of week keys.

- **#5645 Calendly import errors.** Status-bearing API messages vs the
  no-status fallback. Not a silent split.

- **#5646 / #5648 / #5639 Meet landing polish.** CSS and footer copy.
  Iteration, not debt.

- **#5636 getting started for guests only.** Small header fix. Leave.

- **Churn-guarded files.** `copy-static-assets.ts` and
  `service-status.markup.ts` (#5513), `booking.contracts.ts` (#5495),
  `landing-calendar-open.util.ts` (#5532), `landing-pricing-copy.test.ts`
  (#5487 / #5632). Dead `<!-- footer-pirate -->` still waits until
  2027-01-12.

- **Card-less trial-ending email.** Escalated 2026-12-17. Not a sweep fix.

## 2026-12-18

One finding, one PR: #5613 put billed terms on the visible homepage plan, and
the pin that exists for those terms never reads that HTML. The window after
#5610 (that sweep's own output, excluded) is 21 merges: #5606, #5608, #5611,
#5612, #5613, #5614, #5615, #5616, #5617, #5618, #5619, #5620, #5621, #5622,
#5623, #5624, #5625, #5626, #5627, #5630 and #5631. Gate step 1 was clean on
all three detectors before the finding: `bun knip` reports no unused files or
exports (the same three standing config hints), `bun lint` passes every rule,
`bun type-check` passes. History is 5183 commits, not shallow.

**The finding.** `BILLING_PLAN.DISPLAY_PRICE` and `TRIAL_LENGTH_DAYS` own the
monthly price, interval, and trial length. Meet landing interpolates them.
The homepage cannot: `index.html` and `desktop.js` are copied into the build
verbatim. #5412 / #5487 pinned the desktop `pricing` command by reading those
three numbers back out of the `PRICING` template. #5613 then added a plan
section users actually scroll to, with the same terms as literals:

- hero: `$7.99/mo`
- Compass Pro card: `$7.99` `/mo` and `Start 7-day free trial`
- compare table Compass row: `$7.99`

`landing-pricing-copy.test.ts` still only opened `desktop.js`. Changing
`BILLING_PLAN` fails that test until the CRT command is updated, then goes
green while the plan section keeps advertising the old price. Verified by
editing only the featured card to `$8.99`: the three desktop cases still
passed; the new card assertion failed. Closed by extending the same seam to
the hero, the featured card, and the Compass compare row, plus the plan
section's `N-day` trial line. Values, not sentences. Behavior preserving.

**Examined and left alone.**

- **The annual `$79.99 a year, two months free` line.** No yearly amount
  exists on `BILLING_PLAN` (`DISPLAY_PRICE` is monthly 799 USD). Pinning it
  would invent an owner. Same keep as bujo's `$79.99` literals.

- **`up to 3 meeting types` and `15 minutes to 2 hours`.** Marketing prose,
  not second owners of `BOOKING_MAX_MEETING_TYPES` /
  `BOOKING_DURATION_MINUTES`. Same keep as 2026-12-13 #5520 and 2026-12-17
  Meet copy. #5619 made free and paid share the cap; the copy PRs in this
  window updated the prose to match. Do not fold.

- **`bookingWebsiteButtonHtml` vs `escapeHtml`.** #5612 re-encodes `&` and
  `"` for an href instead of importing `@core/util/escape-html.util`. The
  2026-11-28 sweep shipped that fold for user-typed description HTML, which
  is XSS-shaped. This input is `buildBookingUrl(slug)`: slugs and type ids
  cannot contain `<`, `>`, or `"`. Shared shape, not shared intent (href
  attribute breakers vs general HTML). A two-line replace is not a silent
  product split.

- **`meetingTypesForMeetAccess` after #5619.** `free` and `full` both return
  `resolveBookingMeetingTypes(page)`; only `blocked` returns `[]`. That is
  the simplification #5619 already made. The `"full" | "free" | "blocked"`
  union still earns its keep in `resolveMeetAccess` (one-time links,
  branding). Collapsing the helper's parameter is taste.

- **`BookingAfterBookingUrlSchema` vs `isHttpOrHttpsUrl`.** https-only, max
  500, empty-to-null. `safe-http-url` allows http. Different intent. Do not
  reopen `normalizeHttpUrl`.

- **Founder bio on `/about` vs `MEET_FOUNDER_BODY`.** Same paragraph today.
  Static HTML cannot import the Meet copy module; injecting through
  `copy-static-assets.ts` is off limits (#5513) and was refused for products
  copy on 2026-12-13. About can lengthen without Meet changing.

- **Month view and click-to-act (#5606, #5608, #5599 cluster).** Active
  product iteration. Churn guard.

- **Churn-guarded files.** `copy-static-assets.ts` and
  `service-status.markup.ts` (#5513), `booking.contracts.ts` (#5495),
  `landing-calendar-open.util.ts` (#5532), `landing-pricing-copy.test.ts`
  itself (#5487, 2026-12-10). Extended that test because it is the named
  seam for homepage billed terms, not a rework of the CRT pin. Dead
  `<!-- footer-pirate -->` still waits until 2027-01-12.

- **Card-less trial-ending email.** Escalated 2026-12-17. #5573's path still
  skips the warning step. Not a sweep fix.

## 2026-12-17

No code finding, and one escalation. The window the 2026-12-16 second-sweep
entry did not cover is 33 merges: #5569, #5570, #5572, #5573, #5574, #5575,
#5576, #5577, #5578, #5571, #5582, #5579, #5580, #5583, #5588, #5585, #5587,
#5589, #5586, #5581, #5584, #5597, #5590, #5591, #5598, #5600, #5601, #5603,
#5605, #5604, #5607, #5599 and #5609. #5568 is that sweep's own output and is
excluded. Gate step 1 was clean on all three detectors: `bun knip` reports no
unused files or exports (the same three standing config hints), `bun lint`
passes every rule, and `bun type-check` passes. Deepened to 505 commits with
`git fetch --deepen=400` before trusting the churn guard, per the 2026-11-28
note.

**Escalated, not shipped: #5573 made the default trial card-less, and the one
email that warns a trial is ending is gated off for exactly those accounts.**
This is the expired-condition class, and the window created it, but every way
to close it is a product decision, so it is written down here rather than
fixed.

`startTrial` (`billing.service.ts`, new in #5573) stamps
`subscriptionStatus: "trialing"` and `trialEndsAt = now + TRIAL_LENGTH_DAYS`
while requiring and leaving `billing.stripeSubscriptionId` null. That is the
point of the change, and `deriveBillingStatus` labels the result
`isCardlessTrial: true`. The welcome sequence's warning step predates it
(`welcome-sequence.ts`, unchanged since before the deepened history):

```ts
{
  key: "trial-ending",
  delayDays: 5,
  skipIf: (user) =>
    user.billing?.subscriptionStatus === "active" ||
    !user.billing?.stripeSubscriptionId,
},
```

`skipIf` runs at send time (`email-dispatch.service.ts:704`) against the row's
current billing, so a card-less trial always takes the second clause and the
step is always skipped. Its copy says "Your card on file will be charged when
the trial ends", which is why the gate was right before #5573 and is
wrong-premised after: there is no card on file, and the trial does not
convert, it expires.

What follows is not a crash, which is why it reads as fine: at `trialEndsAt`,
`resolveSubscriptionStatus` resolves a card-less `trialing` row to `expired`,
and `WRITE_ACCESS_BY_STATUS.expired` is `false`, so the workspace goes
read-only. The other billing email cannot cover the gap either:
`enqueueBillingConfirmation` is called only from `billing.webhook.service.ts`,
and an account with no Stripe subscription produces no webhook. So the new
default trial sends no email at its start and none before it ends. The signal
the user does get is in-app: `TrialBadge` and `PlanSection` read
`isCardlessTrial`, so anyone who opens Compass during the trial sees it.

Left to a person because every remedy is a product call, not a refactor:
whether a card-less trial should be emailed before it lapses at all, what that
email should say now that nothing is charged, and when it should arrive.
That last one is its own decision: `delayDays` is measured from `signedUpAt`
at enrollment (`buildWelcomeEnrollmentRows`), while a trial now starts
whenever the user clicks Start trial, so the step's own comment ("Trial is
BILLING_PLAN.TRIAL_LENGTH_DAYS (7): heads-up two days before it converts")
only describes a user who starts the trial at signup. Deriving the literal
`5` from `TRIAL_LENGTH_DAYS` would have been this sweep's easy PR and was
refused: it would pin a relationship that the code does not have, on a step
that currently never sends for the path it is about.

**Examined and left alone.**

- **The `ownsEmail` projection, repeated at three call sites.**
  `billing.service.ts`, `booking-readiness.ts` and
  `welcome-sequence.enrollment.ts` each hand-list
  `{ emailConfirmedAt, google.googleId | google, identities }` before calling
  `ownsEmail`, so each is a literal copy of the field set that helper reads,
  and a projection that omitted one would make `ownsEmail` answer false with
  no test failing. Chased as the drift class and refused: the forward path for
  new providers is `identities[]` (see the one-release note in `map.user.ts`),
  which all three projections already include, so the plausible next
  requirement does not split them. Exporting a shared projection constant to
  guard a divergence the schema is converging away from is a fix larger than
  the problem. Revisit if `ownsEmail` ever grows a second top-level field
  outside `identities`, which is what would make these copies diverge for
  real.

- **`verifiedSignupCountFilter` as the trial-start gate** (`billing.service.ts`
  spreads it into the `startTrial` `updateOne` filter). The 2026-12-16 second
  entry deliberately kept this filter separate from `ownsEmail` because one
  feeds a marketing number and the other decides whether Compass may email a
  person, and #5573 then made the marketing-number filter load-bearing for who
  may start a trial. Looked like that decision being quietly undone. It is
  not: the function is documented in `verified-signup.util.ts` as "the query
  form of `ownsEmail`, which cannot run inside Mongo", which is exactly what
  the gate needs, and `email-confirmation.db.test.ts` still runs both over one
  fixture matrix. What is left is that the name says `CountFilter` while one
  of its two uses is access control. Renaming for consistency, and
  inadmissible.

- **#5579's free-tier meeting-type slice.** `meetingTypesForMeetAccess` slices
  the host's meeting types by `resolveMeetAccess`, and a slice enforced on
  display but not on write would let a guest book a type the free tier does
  not offer. Checked all four public guest paths rather than assuming:
  `getPage` (759), `getSlots` (854), `createReservation` (1056) and the
  reschedule path (1791) all resolve access and go through
  `meetingTypesForMeetAccess`; no public path still calls the unsliced
  `resolveBookingMeetingTypes`. Correct as merged.

- **#5598's confirmation-resend contract.** `send_failed` appears in the PR
  description and in `email-confirmation.ts` but not in
  `EmailConfirmationResendStatusSchema`, which reads like a contract that
  lost a case. It is the opposite: the controller maps `send_failed`,
  `user_not_found` and `delivery_unavailable` to 502/404/403 bodies, and only
  the two statuses the schema names are ever parsed into the success
  response, by the same schema on both ends (`email.api.ts`). An internal
  result union deliberately wider than the wire contract.

- **The legacy confirm-your-email regex**
  (`email-confirmation-required.util.ts`). `LEGACY_EMAIL_CONFIRMATION_HINT`
  matches the message text because trial start used to refuse with no code.
  This is the expired-hack class by shape, but its condition has not expired:
  it covers servers running the pre-#5598 build during a deploy. Not yet.

- **`BOOKING_ATTRIBUTION_URL` and the marketing origin generally.** #5589 added
  `"https://www.compasscalendar.com/meet"` to the backend while
  `meet-landing.copy.ts` holds the same URL. Folding just these two leaves
  `/products`, `/pricing`, `/privacy`, `/terms` and a dozen other literals of
  the same origin spread across both apps and three packages, none of which
  this window created. Either the whole origin gets an owner or none of it
  does, and the first is a cross-package change far larger than a sweep.

- **#5576's Winston logger cache.** `loggersByNamespace` memoizes by namespace
  so deploy logs stay readable. `level: process.env["LOG_LEVEL"]` is now read
  once per namespace rather than once per call, which changes nothing in
  practice: callers take `Logger()` at module load, so the level was already
  fixed at startup.

- **#5584 and #5607 on `useAuthModal.ts`.** Two password-reset deep-link fixes
  on one file in one window reads like churn. #5607 adds
  `resumeAuthDeepLinkHold` on open to pair with the `clearAuthDeepLinkHold`
  on close that #5584 added; it completes that change rather than reworking
  it. Not a sweep lead, by the #5204/#5205 precedent.

- **Month view (#5580, #5581, #5600, #5605, #5599) and the marketing surface
  (#5570, #5572, #5578, #5579, #5585, #5590, #5591, #5601, #5603).** Fourteen
  of the window's 33 merges, both under active product iteration behind a
  rollout flag or on a page being redesigned. The churn guard applies, and
  visual iteration on a product surface is not structural debt.

- **Sweep mechanics.** The bar held: 33 merges, no code PR, and the one real
  finding escalated rather than being shipped as a smaller fix that would have
  looked like a result. Worth telling the next sweep that the two easy PRs
  this window offered, the `delayDays` literal and the shared projection
  constant, were both refusable for the same reason: each would have pinned a
  relationship the code does not actually hold, and shipping either would have
  made the `trial-ending` gate look attended to while leaving it shut.

## 2026-12-16 (second sweep)

One finding, one PR: #5565's `verifiedSignupCountFilter` tests field presence
where the `ownsEmail` it mirrors tests truthiness, so the public signup stat
and the welcome-email gate can disagree about the same account. The window the
first 2026-12-16 entry did not cover is six merges: #5562, #5564, #5561, #5565,
#5566 and #5567. #5563 is that sweep's own output and is excluded. Gate step 1
was clean on all three detectors before the finding: `bun knip` reports no
unused files or exports (the same three standing config hints), `bun lint`
passes every rule, `bun type-check` passes. Deepened to 471 commits with
`git fetch --deepen=400` before trusting the churn guard; no `refactor:` commit
has touched `email-confirmation.ts`, `public-stats.service.ts` or
`welcome-sequence.enrollment.ts` in 30 days.

**The finding.** The 2026-12-15 entry kept #5546's confirmation gate because
"the new `incomingHasVerifiedLogin` condition and the queued-row skip both read
ownership through one `ownsEmail` helper rather than re-deriving it. An abuse
fix with a single owner for its rule". #5565 landed the next day and added a
second deriver of that rule, ten lines below it in the same file:

```ts
export function ownsEmail(user) {
  return Boolean(
    user.emailConfirmedAt || user.google?.googleId ||
      (user.identities?.length ?? 0) > 0,
  );
}

export function verifiedSignupCountFilter(): Filter<Schema_User> {
  return { $or: [
    { emailConfirmedAt: { $exists: true } },
    { "google.googleId": { $exists: true } },
    { "identities.0": { $exists: true } },
  ] };
}
```

The field paths match, so the copy reads as safe; the *predicates* do not.
`$exists: true` matches a field that is present and falsy. Verified against
HEAD with an in-memory Mongo, inserting one user per shape and comparing
`countDocuments` to `ownsEmail`:

```
google slot with an empty googleId -> counted: 1, ownsEmail: false
null emailConfirmedAt              -> counted: 1, ownsEmail: false
```

`google.googleId: ""` is reachable: both `refreshGoogleProfile` and
`googleSignup` write `gUser.sub ?? ""`. Such an account is advertised on the
landing page as a signup while `ownsEmail` refuses it a welcome email, which is
the exact set #5565 set out to exclude ("landing stats count only confirmed or
OAuth-linked users"). The plain unconfirmed password signup, that commit's main
target, is counted correctly: `upsertUserFromAuth` omits `google` entirely and
`mergeLoginIdentities` leaves `identities` undefined, so neither clause matches.

The guard could not have caught it. The only test on the filter asserted the
filter's own literal shape back to itself, so it passes however the two drift
and fails whenever either is corrected.

Closed by matching each clause to its counterpart (`$type: "date"`,
`$type: "string"` with `$ne: ""`) and replacing the tautology with
`email-confirmation.db.test.ts`, which runs both over one fixture matrix. Not
folded into a single owner: `ownsEmail` decides whether Compass may email a
person and the filter feeds a marketing number, and those can change for
different reasons, so this is the 2026-11-10 `remainderMasterId` remedy, a
mirror pinned on both sides rather than collapsed. On HEAD the new test fails on
exactly the two shapes above and on the aggregate (5 counted, 3 owned).

**Examined and left alone.**

- **#5565 / #5566 signup abuse signals.** `EMAIL_SIGNUP_HONEYPOT_FIELD_ID`,
  `EMAIL_SIGNUP_FILL_MS_FIELD_ID` and `EMAIL_SIGNUP_MIN_FORM_MS` have one owner
  in `packages/core/src/auth/email-signup-abuse.constants.ts`; the web signals
  builder, the SuperTokens `formFields` registration and the backend assessor
  all import them. #5566 renamed the started-at field and updated every site.
  The `compass_hp` and `compass_fill_ms` literals in `AuthModal.test.tsx` and
  `header-session.test.ts` pin a wire contract from outside the module, which is
  a guard rather than a second owner.

- **`name="compass_aux_0"` on the honeypot input** (`SignUpForm.tsx`). Looks
  like a drifted copy of `EMAIL_SIGNUP_HONEYPOT_FIELD_ID`, and is deliberately
  not one: #5566 renamed the DOM attribute to something non-semantic so password
  managers do not autofill it, while the transport id stays `compass_hp`. The
  value reaches the server through React state, not the `name`. Deriving one
  from the other would undo that fix.

- **#5567 rate-limit skip split across two files.** A one-function
  `-skip.predicates.ts` imported only by a one-function `-skip.util.ts` reads
  like ceremony, but the split is what keeps the staging-only condition unit
  testable without `CONFIG` or `AsyncLocalStorage`, and the production-ignores-
  the-spoofable-header rationale is in the comment. Taste, not debt.

- **`MICROSOFT_GRAPH_ORIGIN`-style allowlists.** `emailSignupPerIpLimiter` and
  `emailSignupGlobalLimiter` repeat `windowMs`, `standardHeaders` and the
  handler. Their limits (5 vs 40) and key generators are the point of having
  two; folding the shared options into a factory to save six lines is a fix
  larger than the problem.

- **The `/api/signup` no-op pass-through** (`express.server.ts`). `app.post(..., (_req, _res, next) => next())` exists so the limiters run on that path before
  SuperTokens claims it. Odd-looking and load-bearing; the comment above the
  mount explains the ordering.

- **#5561 Month grid simplification.** Deleted `month-grid-layout.ts` and moved
  the work into `MonthGridCell`/`MonthView`. `bun knip` confirms nothing dangles.
  The Month view is under active product iteration (#5530 then #5561 inside the
  window) and the churn guard applies.

- **#5562 phone homepage notes app.** Landing `desktop.js`/`desktop.css` product
  iteration, three weeks after #5557 rewrote the same surface. Visual design
  churn, not structural debt, same judgment as the reflection typography cluster.

- **#5564 day-column stress test.** Fifteen-line e2e timezone pin across
  utc/denver midnight. A test stabilized against a real boundary, not widened.

- **Backend suite baseline.** 77 pre-existing failures in the HTTP controller
  and SSE suites in this container, identical on clean `origin/main`
  (1149 pass / 77 fail) and with the change (1156 pass / 77 fail, the +7 being
  this PR's new cases less the deleted tautology). Environmental, not a lead.

## 2026-12-16

One finding, one PR: #5552's conference href helper never reached Up Next or
the host-inbox meet-link picker, so a javascript: URL with a Meet hostname
still becomes a join href. The window the 2026-12-15 entry did not cover is
thirteen merges: #5549, #5547, #5550, #5530, #5551, #5556, #5552, #5557,
#5553, #5558, #5554, #5555 and #5560. #5548 is that sweep's own output and is
excluded. Gate step 1 was clean on all three detectors before the finding:
`bun knip` reports no unused files or exports (the same three standing config
hints), `bun lint` passes every rule, `bun type-check` passes. History 5120
commits, not shallow.

**The finding.** `toVirtualMeetingHref` (#5552) owns "normalized http(s) href
for a recognized conference host" and the inbox test pins `javascript:alert(1)`.
Two leftover sites still implement the same rule as host-match plus raw URL:

```ts
return isVirtualMeetingUrl(raw) ? raw : undefined;
```

`isVirtualMeetingUrl` does not check protocol. Verified against HEAD:

```
javascript://meet.google.com/%0Aalert(1)
```

parses as `{ protocol: "javascript:", hostname: "meet.google.com" }`. The
inbox helper returns undefined. `resolveUpNextJoinUrl` returns the javascript:
string, and `UpNextCard` puts it on `href` and `window.open`. `pickMeetLink`
would emit the same string as `meetLink` for the guest email CTA. The Up Next
suite never tries a javascript: conference URL, so it stays green.

Closed by routing both leftovers through `toVirtualMeetingHref`, and by
implementing that helper with `toHttpOrHttpsHref` so the http(s) rule has one
owner. Behavior preserved for real Meet/Zoom links: `https://meet.google.com/abc-defg-hij`
and `https://zoom.us/j/123456789` still round-trip as those hrefs. The
regression test feeds Up Next the javascript: Meet URL above; it fails on HEAD
with that string as the join href.

**Examined and left alone.**

- **#5549 cancel reason.** `BOOKING_CANCEL_REASON_MAX_LENGTH` is the one owner;
  the guest form, the input schema, and the reservation record all import it.
  `booking.contracts.ts` is also off limits (#5495).

- **#5547 public-stats prefetch, then #5557 deleted the format block.** The
  `landing-journey-public-stats-format.ts` eval of `journey.js` is gone with
  the terminal rewrite. `createPublicStatsReader`'s cache is gone too;
  `public-stats.js` is prefetch-only. That file is off limits (#5548).

- **#5550 status completion.** Four-line e2e flake pin, then rewritten in
  #5557. Not a lead.

- **#5530 Month view.** New window/layout/shortcut modules. `DAYS_IN_WEEK = 7`
  is local arithmetic, not a second owner of a named constant. Do not fold
  month layout into week overlap: they change for different reasons.

- **#5551 Graph URL guard.** `MICROSOFT_GRAPH_ORIGIN` looks like a copy of
  `MICROSOFT_GRAPH_BASE_URL`'s host. It is the allowlist for attacker-controlled
  nextLink/deltaLink values, not a caption derived from the base URL. Deriving
  origin from `BASE_URL` would make a poisoned base URL also poison the
  allowlist. Leave the pin.

- **#5556 then #5557 landing rewrite.** `desktop.js` ticker copy ("people
  signed up") and about copy ("people have signed up for Compass") share
  shape, not intent. `STATUS_WORDS` vs `service-status.js` overview labels
  are different UI. `journey.js` is deleted; the old churn guard on it is
  moot. `copy-static-assets.ts` is still off limits (#5513).

- **#5552 `normalizeHttpUrl` in Up Next description parsing.** Description
  extraction already requires `https?:` in the regex, so javascript: cannot
  enter that path. Folding it into `toHttpOrHttpsHref` would reject
  `https:host/path` hrefs that today get normalized. Leave it.

- **#5552 `isHttpOrHttpsUrl`.** Only the unit test imports it. knip does not
  flag it. Not a leftover href site.

- **#5553 / #5558 booking uptime canary.** Heartbeat and slot-recovery checks
  in CI scripts. Not a drifted domain rule.

- **#5554 host readiness copy.** One fallback in `BookingStatusHeader`. No
  second owner.

- **#5555 stable meeting-type links.** Host copy includes `?type=` for every
  saved type, including type #1; the guest page omits type #1 from the URL.
  Different intent (stable host links vs short guest URLs).
  `booking.contracts.ts` is off limits (#5495).

- **#5560 Calendly cutover origins.** `compassOrigins` is an allowlist of
  production hosts, not a copy of `FRONTEND_URL`. Folding them would reject
  production URLs in local and local URLs in production.

## 2026-12-15

One finding, one PR: #5545's stats line names its anchor date twice, once as
the data the day count derives from and once as display text, with nothing
tying them. The window the 2026-12-14 entry did not cover is five merges:
#5542, #5543, #5544, #5545 and #5546. #5539 is that sweep's own output and is
excluded; #5540 is a docs-only append to this file. Gate step 1 was clean on
all three detectors before the finding: `bun knip` reports no unused files or
exports (the same three standing config hints), `bun lint` passes every rule,
`bun type-check` passes. Deepened to 350 commits with `git fetch --deepen=300`
before trusting the churn guard, per the 2026-11-28 note. No `refactor:`
commit has touched `public-stats.js` or its test in 30 days; #5545 is the
feature that created both.

**The finding.** `public-stats.js` (#5545, one day old) computes the day count
from `FIRST_CODE_LOCAL` and then prints the same date as a literal in the
sentence beside it:

```js
const FIRST_CODE_LOCAL = { year: 2021, month: 1, day: 1 };
...
return `${days.toLocaleString("en-US")} days since the first line of code (Feb 1, 2021)`;
```

This is the `WEEKS_PER_ROW` shape: a number derived from a constant printed
next to a caption hardcoded as text, in one rendered string, so the two can
disagree and the result is a self-contradictory sentence rather than a
crash. Verified against HEAD by moving the anchor one month to
`{ year: 2021, month: 2, day: 1 }`: the two tests that exercise the default
anchor failed on the **count** only (2,142 to 2,114), and once those expected
numbers were updated the way the failure invites, all four tests passed while
the homepage shipped `2,114 days since the first line of code (Feb 1, 2021)`.
2,114 days before Dec 14 2026 is Mar 1 2021, not Feb 1. Nothing in the suite
compares the printed date to the date counted from.

Closed by deriving the parenthetical from the anchor through a shared
`firstCodeDate`, so one definition feeds both halves of the line. Behavior
preserved: `toLocaleDateString("en-US", { month: "short", day: "numeric",
year: "numeric" })` on a local-midnight anchor returns exactly `Feb 1, 2021`,
checked under UTC, America/New_York and Asia/Tokyo, so the rendered string and
the `homepage.spec.ts` assertion on it are byte-identical to before. The
regression test moves the anchor to March and asserts the caption moves with
it; it fails on HEAD with the contradictory line above.

The third copy, the `/** ... Feb 1, 2021 ... */` JSDoc, is gone with it. The
`e2e/onboarding/homepage.spec.ts:403` literal stays: it pins shipped copy from
outside the module, which is a guard rather than a second owner, and after this
change it fails if the anchor moves.

**Examined and left alone.**

- **#5546's confirmation gate** (`user.service.ts`, `welcome-sequence.context.ts`,
  `landing.routes.config.ts`). The new `incomingHasVerifiedLogin` condition and
  the queued-row skip both read ownership through one `ownsEmail` helper rather
  than re-deriving it, and the rate-limit change carries its rationale in a
  comment. An abuse fix with a single owner for its rule; nothing to fold.

- **#5543's constraint-checker edit** (`check-agent-constraints.ts`). Moving
  the e2e Bun pin from `npm install bun@<version>` to `bun-version:` tracked
  the workflow's new install mechanism and updated `RULE_HELP` with it. The
  `bun-pin` rule still enforces equality with `test-unit.yml`, so this is a
  detector following its subject, not a weakened check.

- **#5542 superseded by #5545 the same day.** `signup-count` became
  `public-stats` within four hours, with the legacy route dropped in the
  second commit of the same PR. Two same-day commits on one path look like
  churn but leave one module behind, not two. Not a sweep lead.

- **`journey.js` is off limits.** #5544 (help status suffix), #5545 and #5542
  all touched it inside the window and `refactor(web): pin the landing week
  grid to its stylesheet` (#5436) is within 30 days. The terminal demo is
  under active product iteration; the churn guard applies.

- **`createPublicStatsReader`'s hand-rolled cache** (`public-stats.js`). A
  module-scope `cached`/`nextCheck`/`pending` trio duplicating what the
  backend service already caches for ten minutes. It looks like a candidate
  until you notice the two caches bound different things: the server's bounds
  database load across all visitors, the client's bounds refetches within one
  page session and dedupes in-flight reads. Folding them is not possible and
  naming them as one constant would couple a database decision to a UI one.
  `refreshInterval` matching the server's ten minutes is a coincidence worth
  leaving uncoupled.

## 2026-12-14

One finding, one PR: #5536's generated marketing footer writes `from=bujo` on
the BuJo signup CTA, and yesterday's HTML glob never sees it. The window the
2026-12-13 entry did not cover is six merges: #5533, #5534, #5535, #5536,
#5537 and #5538. #5532 is that sweep's own output and is excluded. Gate step 1
was clean on all three detectors before the finding: `bun knip` reports no
unused files or exports (the same three standing config hints), `bun lint`
passes every rule, `bun type-check` passes.

**The finding.** `landing-calendar-open.util.ts` (#5532) owns the handoff
sources. Its test globs `src/landing/*.html` for `from=` in `/week` hrefs.
#5536 replaced inline footers with `renderMarketingFooterHtml`, which calls
`marketingSignupHref`. BuJo's signup URL is built in TypeScript:

```ts
if (campaign === "bujo") {
  return "/week?auth=signup&from=bujo&utm_source=landing&utm_campaign=bujo";
}
```

The source HTML is `<!-- compass-marketing-footer -->`, so the glob stays
green while this writer disagrees with the map. Two sites, no check between
them:

1. Rename or drop `bujo` in `LANDING_CALENDAR_OPEN_EVENTS` and the footer
   still ships `from=bujo`. Signup arrivals get the welcome modal the landing
   page is meant to replace, and `bujo_calendar_opened` never fires. The HTML
   glob fails only for the in-page CTAs, not this one.
2. A later campaign (`products`, `for`) that copies the special case and
   writes `from=products` compiles and silently misses the map. `ProductEvent`
   has no `products_calendar_opened`.

Closed by pinning `marketingSignupHref` to the owning source list in
`marketing-chrome.copy.test.ts`. The listed signup campaigns (`bujo` today)
`satisfies readonly LandingCalendarOpenSource[]`, so dropping that key from
the map is a type error in the test project, and every `from=` the function
writes is asserted to be in `LANDING_CALENDAR_OPEN_SOURCES`. Homepage, meet,
products, and for still omit `from` (the 2026-12-13 product residual).

The pin lives in the test file on purpose. Importing
`LandingCalendarOpenSource` into `marketing-chrome.copy.ts` cycles through the
route tree and collapses `useSearch({ from: "__root__" })` to `{}` (verified:
`play-link.tsx` TS2339). The util is also off limits under the churn guard
(#5532, yesterday). Do not "fix" the cycle by splitting that file in a later
sweep unless the type graph has actually changed.

**Residual, for a human and not a sweep: signup CTAs that still omit `from`.**
Same product call as 2026-12-13. Homepage, `/products`, `/for`, and `/meet`
signup still go to `/week?auth=signup` without a handoff source. Adding any
of them to the test's `SIGNUP_HANDOFF_CAMPAIGNS` is the behavior change.

Areas examined and deliberately kept:

- **`journey.js` / landing demo** (#5533, #5537, #5538). Off limits under the
  churn guard (#5436, 2026-12-04). #5538 ungrouped `.intro` from
  `.command-preview { position: absolute }`, a layout fix, not a second owner.
  Load-bearing DOM.

- **`copy-static-assets.ts` and `service-status.markup.ts`.** Off limits
  (#5513, 2026-12-12). #5536 extended both for chrome injection. Dead
  `<!-- footer-pirate -->` branch in `withFooter`: no HTML still writes that
  marker (the email pirate `<!-- landing-pirate -->` is live). Revisit after
  2027-01-12, not now.

- **#5534 Block Party rename.** No leftover user-facing "Block Party" / "block
  party" strings. Shotgun rename of one name, not a drifted constant.

- **#5535 `shouldShowPointerHint`.** Single owner next to
  `ONBOARDING_SURFACE_PRIORITY`. `POINTER_HINT_COMPANIONS` is the companion
  list, not a parallel priority table. RootShell is the only caller.

- **`products.copy.ts` vs `products.html`.** Headings, descriptions, CTAs, and
  the canonical URL are editorial HTML pinned by `landing-products.test.ts` to
  the copy module (the 2026-12-01 landing-pricing pattern). The plan note is
  injected from `BILLING_PLAN`. Do not inject the rest through
  `copy-static-assets.ts`.

- **Meet blurb on `/products` vs `/meet`.** `PRODUCTS_MEET_DESCRIPTION` and
  `MEET_LANDING_SUPPORTING` are the same sentence today. Shared shape, not
  shared intent: the overview page can shorten later without `/meet`
  changing. Prose, not a second `BOOKING_DURATION_MINUTES` owner.

- **React vs DOM product menu.** `useCompassProductMenu` and
  `compass-product-menu.dom.ts` both open/close/Escape/outside-click.
  Static pages have no React root; Meet does. Markup is SSR'd from
  `CompassProductMenu`, so the item list has one owner
  (`MARKETING_PRODUCT_MENU_ITEMS`). Load-bearing dual runtime. A shared state
  machine would be a fix larger than the problem.

- **`crt.css` mobile masthead rules vs `marketing-chrome.css`.** Different
  media queries (coarse pointer vs narrow viewport) and homepage-specific
  companions (`.desktop-demo`, `.week-backdrop`, `.terminal`). Do not fold.

- **`MARKETING_PRODUCTS_OVERVIEW_HREF` vs `landing-static-path` `/products`.**
  Menu href vs serve-path map. The 2026-12-13 entry already said not to fold
  routing, build steps, and the index list. Sitemap `/products` is SEO.

- **Compass wordmark.** #5536 owns it in `CompassBrandMark` and injects it.
  The 2026-12-13 four-copy keep is closed by that feature, not by this sweep.

## 2026-12-13

One finding, one PR: the landing calendar handoff's source list and its
telemetry event names were two parallel definitions, and the `from` values the
static pages write were pinned to nothing. The window the 2026-12-12 entry did
not cover is fourteen merges: #5514, #5515, #5516, #5517, #5518, #5519, #5520,
#5521, #5522, #5523, #5524, #5525, #5526 and #5528. #5513 is that sweep's own
output and is excluded; #5527 is a dependency bump and #5515 is a docs-only
append to this file. Gate step 1 was clean on all three detectors before the
finding: `bun knip` reports no unused files or exports (the same three standing
config hints), `bun lint` passes every rule, `bun type-check` passes. Deepened
to 366 commits with `git fetch --deepen=300` before trusting the churn guard,
per the 2026-11-28 note. No `refactor:` commit has touched
`landing-calendar-open.util.ts`, its test, or `track.ts` in 30 days; the
commits that have are all feature and fix work.

**The finding.** `landing-calendar-open.util.ts` (#5522, one day old) held the
set of landing pages that hand off to the calendar as a literal tuple, and
derived each one's activation event with a two-branch ternary whose else branch
was a catch-all:

```ts
export const LANDING_CALENDAR_OPEN_SOURCES = ["homepage", "bujo"] as const;
...
track(
  source === "homepage" ? "homepage_calendar_opened" : "bujo_calendar_opened",
);
```

Two sites can disagree with no check between them.

1. **The set and the event map.** Adding a third source to the tuple compiles
   clean and silently reports that page's arrivals as `bujo_calendar_opened`.
   Verified against HEAD: adding `"for"` to the tuple produced zero type
   errors, and every `from=for` arrival would have landed in the BuJo funnel.
   This is not hypothetical. `/for` shipped the day before this sweep (#5521)
   with `utm_campaign=for` on its CTAs, so `from=for` is the obvious next
   edit, and `ProductEvent` already carries no `for_calendar_opened` to catch
   it.
2. **The `from` values in the static pages.** `index.html`, `for.html` and
   `bujo.html` write `from=` into their `/week` hrefs by hand. The only checks
   were `landing-bujo.test.ts` string literals that mirror the href, so they
   pin the HTML to itself rather than to the owning set. A page that writes a
   `from` the util does not know gets no handoff at all: the welcome modal
   appears where the landing page was meant to replace it, and no event fires.

Closed mechanically in both directions, behavior preserved for the two current
sources. The event map is now the single owner and the source union is its
keys, so a new landing page cannot join the handoff without naming a real
event: adding one with an unregistered name is now a type error at that line
(verified, TS2820). And the util's test now globs `src/landing/*.html`,
extracts every `from=` in a `/week` href, and asserts membership in
`LANDING_CALENDAR_OPEN_SOURCES`, so it covers landing pages that do not exist
yet. Verified failing: `from=for` in `for.html` and a typo'd `from=home` in
`index.html` each fail the named page's case, where both passed on HEAD.

**Residual, for a human and not a sweep: two CTAs that carry no `from`.**
Fixing either changes behavior, so both are a product call, not debt.

- `index.html`'s "Create an account" CTA is
  `/week?auth=signup&utm_source=landing&utm_campaign=homepage`, with no
  `from=homepage`, while "Open calendar" on the same page has it. #5522 added
  `from=bujo` to exactly this CTA on the BuJo page and left the homepage one
  behind, so today a new visitor who signs up from the homepage still gets the
  welcome modal the landing page is supposed to replace, and
  `homepage_calendar_opened` never fires for that path. Whether the signup
  route should suppress the modal is the decision.
- `for.html`'s signup and login CTAs carry no `from` at all, and `for` is not
  a handoff source. Whether `/for` should hand off like the other two landing
  pages is a product decision; if it should, the type gate above now forces
  its event name to be named.

Areas examined and deliberately kept:

- **The compass wordmark SVG in four copies** (`index.html`, `for.html`,
  `bujo.html`, and `MeetLandingPage.tsx` as of #5525). One 16x16
  `aria-hidden` pixel-art path, duplicated per page. Three copies live in
  static HTML with no bundler and cannot import anything, and the fourth is
  React in another app, so the only way to share it is marker injection
  through `copy-static-assets.ts`, which is off limits under the churn guard
  (#5513, 2026-12-12) and is the file the landing work rewrites most. The
  symptom when they diverge is a logo that differs between landing pages:
  cosmetic, immediately visible, and not worth a build-time contract. A fix
  larger than the problem.

- **The landing status disclosure** (`copy-static-assets.ts`,
  `service-status.markup.ts`, `service-status.test.js`). Off limits under the
  churn guard: #5513 is a sweep commit from 2026-12-12. #5525 reworked it
  again. See the note to the user below rather than a finding here.

- **`landing-static-path.ts`.** The `/for` page map, the legacy `/start`
  redirect and the homepage test are owned in one module that `dev.ts`,
  `copy-static-assets.ts` and `self-host/serve-web.ts` all import rather than
  re-implement. This is what the finding above should look like once fixed,
  and it was already right when #5519 and #5521 added two pages to it.

- **Booking meeting location** (#5517). A twenty-four-file diff for one host
  setting, which is the same shotgun-surgery shape the 2026-12-12 entry
  examined and kept, and the same answer: every bound derives from its core
  owner. `BOOKING_MEETING_LOCATION_MAX_LENGTH` serves both the `.max()` and
  its message, and `BookingMeetingLocationSchema` owns the blank-to-null
  transform for all six readers. A wide contract, not a drifted copy.

- **`reflection-invite-eligibility.util.ts`** (#5526). Both predicates are
  single owners extracted out of the component, each with a test, and the
  seven-day bound is stated once next to the comparison it bounds. Nothing
  to share.

- **`booking-destination-readiness.ts`** (#5516) and
  **`meet-landing.copy.ts`** (#5520). One owner each, extended with a test
  for the new case. Nothing to do.

- **#5514, #5523, #5524 and #5528.** A mobile meet view behind an existing
  entry hook, a dropdown `position` fix, a terminal focus listener, and a
  one-line ownership file. Too small to carry debt.

## 2026-12-12

One finding, one PR: the landing service-status disclosure's markup existed
only in the build script and in an abridged test fixture (see below). The
window the 2026-12-11 entry did not cover is fifteen merges: #5497, #5498,
#5499, #5500, #5501, #5502, #5503, #5504, #5506, #5507, #5508, #5509, #5510,
#5511 and #5512. #5495 is that sweep's own output and is excluded; #5503 is a
dependency bump. Gate step 1 was clean on all three detectors before the
finding: `bun knip` reports no unused files or exports (the same three
standing config hints), `bun lint` passes every rule, `bun type-check`
passes. Deepened to 350 commits with `git fetch --deepen=300` before trusting
the churn guard, per the 2026-11-28 note. No `refactor:` commit has touched
any file in this PR in 30 days; the four commits that have are all feature
and fix work.

**Not a re-litigation, and why.** The 2026-12-11 entry saw this coupling
("The injection and the query are coupled") and deferred it because "landing
is off limits under the churn guard (#5436, 2026-12-04) and is being rewritten
daily". Two things changed after that entry was written. #5506 moved the
disclosure from the footer to the masthead, so the markup that bullet
describes, and the `footer.querySelector("a").href` read it names, no longer
exist; an entry closes a question only until that code's behavior changes, and
it changed twice (#5506, #5511). And the consequence of divergence got worse
in the move: the fallback now writes into a `summary` that holds the brand
wordmark and its logo, where before it rewrote a footer label. The literal
churn guard does not cover these files either. Sweep #5436 touched
`journey.js` and added `landing-week-grid.test.ts`; no sweep has touched
`copy-static-assets.ts`, `service-status.js`, or `service-status.test.js` in
30 days, and #5436's own finding was this same shape, a build-time contract
pinned by a test that had never rendered it. This PR also leaves
`service-status.js` untouched, which is the file the daily iteration keeps
rewriting.

**The finding.** The status disclosure's DOM existed in two hand-maintained
copies that no check could compare:

1. A template string inside `apps/calendar-web/copy-static-assets.ts`,
   injected between the `brand-status-start` and `brand-status-end` markers in
   `src/landing/index.html` at build time, and only when
   `COMPASS_STATUS_PAGE_URL` is set. That variable is set in
   `_deploy-environment.yml` for production, so this copy is the only one that
   ever reaches a browser.
2. A shorter JSDOM fixture in `src/landing/service-status.test.js`, which
   supplied `.status-overview-label` and the `ul` as a bare `details` with a
   stand-in `<summary>Compass</summary>` and none of the `.status-panel`
   wrappers, the `.status-history` link, or the real wordmark.

Nothing connected them. `bun test:web` never builds the landing page, and
`e2e/onboarding/homepage.spec.ts` runs against a build with no
`COMPASS_STATUS_PAGE_URL`, so no suite had ever rendered copy 1.

The symptom when they diverge is silent and is visible on the homepage.
`renderStatusOverview` reads the heading as `.status-overview-label` and falls
back, when it is absent, to writing the status label into `summary`:

```js
const heading = disclosure.querySelector(".status-overview-label");
if (heading) { /* ... */ } else {
  // A cached landing page may still use its footer summary for the reading.
  const summary = disclosure.querySelector("summary");
  summary.textContent = label;
```

In production that `summary` holds the masthead brand: the pixel compass SVG,
`COMPASS`, and the `mobile-brand` ` CALENDAR` span. Rename or restructure the
heading in copy 1 and the fallback replaces the entire wordmark and its logo
with the words "All clear", while the fixture in copy 2 still carries the old
class and every check stays green.

Closed structurally rather than with a test.
`src/landing/service-status.markup.ts` is now the one owner of the disclosure,
exporting the two markers and `injectServiceStatusDisclosure(html, origin)`.
The build calls it, and the renderer's test builds its fixture by running it
over the real `index.html`, so the test now renders exactly what production
ships, wordmark included, and resolves the disclosure with the same
`details.service-status` lookup `service-status.js` makes on page load. The
test's trigger assertion compares the summary's `innerHTML` before and after
each render instead of a hardcoded `"Compass"`, so the fallback firing is a
failure rather than a passing test on a fixture that cannot show it.

Verified both directions: the injected HTML is byte-identical to what
HEAD's `copy-static-assets.ts` produced for the production origin, and
renaming `status-overview-label` in the owning module now fails
`service-status.test.js` where it previously passed.

Areas examined and deliberately kept:

- **The six-PR booking settings cluster** (#5498, #5499, #5500, #5501, #5502,
  #5512). Adding one host setting touches the core contract, the backend
  record, the mapper, `BookingSettingsSection.tsx`,
  `booking-sequence.fields.ts`, and `docs/features/booking.md`. That is
  shotgun surgery in shape only: every bound already derives from its core
  owner (`BOOKING_BUFFER_MINUTES` builds `BUFFER_OPTIONS`,
  `BOOKING_MAX_DAILY_BOOKING_LIMIT` builds the limit options,
  `BOOKING_GUEST_QUESTION_MAX_LENGTH` is the input's `maxLength` and its
  message), and `pickAdminPutBookingPageInput` already holds the web form
  state and the record mapper to one field list. The six sites are a wide
  contract, not a drifted copy.

- **Per-field defaults stated twice.** Each new setting's default appears as a
  Zod `.default()` on `BookingPageSchema` and
  `AdminPutBookingPageInputObjectSchema`, and again as a `??` fallback in
  `pickAdminPutBookingPageInput` and `mapBookingPageRecordToWire`. They are
  the same value for two different readers: the schema default serves a wire
  parse, the `??` serves callers that build the input before any parse. Making
  the pick derive from the schema would mean running the schema inside it.
  Left as is.

- **`slotContextWindows`** (#5498). The widened busy and whole-host-local-day
  booking windows are computed in one helper that both the listing path and
  the confirm path call, which is exactly what keeps "offered" and "bookable"
  agreeing. Correct as written.

- **`BOOKING_MAX_HORIZON_DAYS` and `BUSY_QUERY_MAX_WINDOW_MS`.** Both are 60
  days, declared independently in `booking.contracts.ts` and
  `sync/availability.contracts.ts`. Not folded: a product horizon and a sync
  query cost bound change for different reasons, and coupling them would make
  raising one silently raise the other. Residual, for a human and not a
  sweep: because `slotContextWindows` widens the busy read by the buffer on
  both sides and then clamps `busyEnd` to `busyStart + BUSY_QUERY_MAX_WINDOW_MS`,
  a maximal 60-day slots request on a page with a buffer drops up to
  `2 x bufferMinutes` of busy facts at the far end of the window. Confirm
  re-reads a short window around the slot, so the effect is a slot that is
  offered and then refused, not a double booking. Deciding whether the listing
  window should shrink or the busy bound should grow is a product call.
  Checked after the fact, so the next sweep does not re-derive it: the clamp
  cannot fire in product. `getPublicBookingMonthWindow` requests one
  guest-timezone month at a time, clamped to `[today, now + maxHorizonDays]`,
  so the widest window any client asks for is about 31 days and
  `windowEnd + bufferMs` stays well inside `busyStart + 60 days`. Reaching the
  gap takes a direct call to the public slots endpoint with a near-60-day
  window against a buffered page. That is what keeps it off a sweep's list
  rather than merely behavior-changing: it is narrow, self-correcting at
  confirm, and `slotContextWindows` was a day old in a file under active work.
  Filed for a human with both fix options rather than shipped.

- **The cached-markup fallbacks in `renderStatusOverview`** (#5506). The
  `summary` and `pre` branches look like expired migration paths, since no
  markup the build emits today has a `pre` or a bare `summary` reading. The
  condition has not expired: the landing page is a static HTML file and the
  script is fetched from the fixed path `/start/service-status.js`, so a
  browser or CDN holding yesterday's HTML will run today's script. One day
  old and deliberate. Kept, and the finding above is what makes the dangerous
  one observable.

- **`service-status.js`'s module-level DOM work.** The file mixes pure
  functions with a module-scope `document.querySelector` and a block of
  listener wiring. It is a plain-JS module loaded directly by a page with no
  bundler and no framework, so the side effects at import are the page's
  entry point. Load-bearing shape, not debt.

- **The four-PR landing status churn** (#5494, #5497, #5506, #5511, three
  days). Visual and behavioral iteration on a surface shipped last week, each
  PR replacing the previous reading rather than patching around it. Feature
  iteration, not a sweep lead. Worth watching only if a fifth PR reworks the
  same reading again.

- **One-time link hashing** (#5500). `tokenHash` reuses `hashCancelToken`, the
  single owner, and `public-booking.service.db.test.ts` re-derives the digest
  with `node:crypto` itself. A test that recomputes the primitive
  independently is verification, not a second implementation.

- **`BOOKING_ONE_TIME_LINKS_KEPT` (50) and `BOOKING_PREVIOUS_SLUGS_KEPT` (5).**
  Each is declared once, next to the `$slice` or the `slice` that enforces it,
  and bounds an unrelated list. Nothing to share.

- **`mongo-network-error.util.ts`** (#5509). One owner for the transient
  strings, extended with a test for the new one. Nothing to do.

- **#5504, #5507 and #5510.** A toast width rule moved to CSS, a landing
  header `position`, and one word in a practice-game task list. Too small to
  carry debt.

## 2026-12-11

One finding, one PR: the booking meeting lengths were kept as four hand-synced
copies (see below). The window the 2026-12-10 entry did not cover is twelve
merges: #5356, #5482, #5483, #5484, #5485, #5486, #5488, #5489, #5490, #5491,
#5492 and #5494. #5487 is that sweep's own output and is excluded; #5482 to
#5486 are dependency bumps. Gate step 1 was clean on all three detectors
before the finding: `bun knip` reports no unused files or exports (the same
three standing config hints), `bun lint` passes every rule, `bun type-check`
passes. Deepened to 372 commits with `git fetch --deepen=300` before trusting
the churn guard, per the 2026-11-28 note.

**The finding.** The set of meeting lengths a booking page can offer lived in
four places that had to be edited together, and #5489 edited all four by hand
to add 90 minutes:

1. `BookingDurationMinutesSchema`, a `z.union` of `z.literal` values in
   `packages/core/src/types/booking.contracts.ts`. The validator: the backend
   parses every incoming duration through it.
2. `BOOKING_MAX_DURATION_MINUTES = 90`, a bare literal in the same file.
3. `BOOKING_DURATION_OPTIONS = [15, 30, 45, 60, 90]` in
   `apps/calendar-web/src/booking/booking.util.ts`, typed
   `readonly BookingDurationMinutes[]`, which feeds the picker, the setup
   step, and the next-unused-type default.
4. Two hardcoded ISO instants in
   `packages/backend/src/booking/booking-reservation.repository.test.ts`,
   which spell out 90 minutes of slack as wall-clock strings.

The symptom when they diverge is silent and is not a matter of taste.
`confirmedReservationScanRange` widens the confirmed-reservation overlap scan
backwards by `BOOKING_MAX_DURATION_MINUTES`, and its own comment says why:
"Meeting types can differ in length, so the range extends the longest allowed
meeting before the window." Add a longer duration to the schema and leave the
bound behind, and the scan starts too late to see a confirmed reservation that
began before the window but still overlaps it, so the slot is offered twice.
Nothing catches that: the options array is typed as an array of the union, so a
*subset* type-checks, the bound is a plain number, and the repository test
asserts a fixed instant rather than the relationship.

Closed structurally rather than with a test. `BOOKING_DURATION_MINUTES` is now
the one owner, declared ascending in core; the schema is
`z.literal(BOOKING_DURATION_MINUTES)` (Zod 4 accepts the tuple and still
rejects 20 and 120), the bound is `Math.max(...BOOKING_DURATION_MINUTES)`, and
the web constant is that list. Sites 2 and 3 can no longer disagree with site 1
because they are derived from it, which is better than a test that checks they
agree.

Site 4 was deliberately left as literal instants. Deriving the test's
expectation from `BOOKING_MAX_DURATION_MINUTES` would restate the
implementation and assert nothing. Left alone it becomes the tripwire the
drift needed: adding a length to the owning list now moves the bound
automatically, so the next duration change fails
`confirmedReservationScanRange` loudly and makes the author confirm the new
scan window on purpose. Behavior is identical today, with the same five
lengths and the same 90-minute window.

Areas examined and deliberately kept:

- **#5489's slot stepping.** `MAX_SLOT_STEP_MINUTES = 30` with
  `Math.min(durationMinutes, MAX_SLOT_STEP_MINUTES)` replaced a fixed
  `SLOT_GRID_MINUTES = 15`. It is a product rule about where start times
  land, owned in one place and commented, not a copy of the duration set.
  Unrelated to the finding above and correct as written.

- **#5488's uptime heartbeat thresholds.** `5 * 60_000` for booking,
  `15 * 60_000` for email and sync, inline at the three
  `reportUptimeHeartbeat` call sites. These look like one repeated constant
  but are three independent judgments about how stale each queue may get
  before its monitor should go red, and they sit beside the property each one
  reads (`oldest_pending_age_ms`, `oldest_queued_age_ms`, `oldestDueAgeMs`).
  `RECONCILE_STALE_AFTER_MS_DEFAULT` is also `15 * 60_000`, which is a
  coincidence of a round number, not an owner being drifted from: it bounds
  reconcile staleness, not monitor health. Folding them would couple three
  product decisions that change for different reasons. `reportUptimeHeartbeat`
  itself is the shared part and is already shared.

- **#5490's hardcoded status host in `_deploy-environment.yml`.**
  `vars.COMPASS_STATUS_PAGE_URL || (production && 'https://compass-calendar.betteruptime.com')`
  restates the host that `ops/uptime/main.tf` builds from
  `status_subdomain = "compass-calendar"`, so changing the subdomain in
  Terraform would leave production builds pointing at the old origin. Real,
  but not a sweep's to close: a GitHub workflow cannot read a Terraform local,
  the genuine owner is the `COMPASS_STATUS_PAGE_URL` Actions variable, and the
  literal exists only because that variable is unset. Agents cannot set
  Actions variables (see the AGENTS.md note), so the fix is a human setting
  the variable and deleting the fallback. Recorded here rather than shipped.

- **#5494's landing status widget.** `service-status.js` rewritten around
  `createStatusReader` and `formatStatusReport`, with the footer markup
  injected by `copy-static-assets.ts` and read back via
  `footer.querySelector("a").href`. The injection and the query are coupled,
  but landing is off limits under the churn guard (#5436, 2026-12-04) and is
  being rewritten daily. `refreshInterval = 180_000` and the `360_000`
  max-age are the poll cadence and the staleness ceiling, two different
  numbers, not a copy.

- **#5492 (open location in the context menu).** The model of what this sweep
  wants to see instead of a finding: the menu item takes its keycaps from
  `APP_SHORTCUT_BINDINGS.editOpenLocation.keycaps` rather than spelling the
  chord, and reuses `mapsUrlForLocation` and `openExternalUrl` rather than
  rebuilding the URL. `hasFloatingLayerReason("contextMenu")` is a free-form
  reason string, which the registry's API is by design (`floating-layer.test.ts`
  uses `"a"` and `"b"`). Nothing restated.

- **#5491 (SyncJobWorker determinism).** `syncIndexManifestForTests` derives
  the test manifest from `SYNC_INDEX_MANIFEST` by filtering TTL indexes, so
  there is no second manifest to drift. The `retrySleep` injection on
  `MicrosoftGraphRequestInit` keeps production retry behavior and only lets
  the test skip the wait. Both are the right shape.

- **#5356 (mongo roundtrip timeouts).** One regex appended to the owned
  `TRANSIENT_MONGO_MESSAGE_PATTERNS` list with the driver condition explained
  in a comment, plus a test. Nothing to fold.

- **Repo-wide.** `bun knip` reports no unused files or exports; `bun lint`
  passes every rule, including the Tailwind semantic-color, barrel, and
  locator checks; `bun type-check` passes.

- **Pre-existing, not from this window.**
  `packages/core/src/server/http-server.test.ts` "does not reject a request
  that exceeds maxHeadersCount" fails on `origin/main` as well, with
  `431 Request Header Fields Too Large`. Confirmed by stashing this sweep's
  change and rerunning. Not caused by this window's merges and out of scope
  for a sweep; flagged to the user instead.

## 2026-12-10

One finding, one PR: the landing `pricing` command quoted the plan price and
trial length as literals again (see below). The window the 2026-12-09 entry
did not cover is eight merges: #5471, #5472, #5473, #5474, #5475, #5476,
#5478 and #5479. #5470 is that sweep's own output and is excluded; #5474 is
a dependency patch. Gate step 1 was clean on all three detectors before the
finding: `bun knip` reports no unused files or exports (the same three
standing config hints), `bun lint` passes every rule, `bun type-check`
passes. History was already 5047 commits deep; no deepen needed.

**The finding.** #5471's start menu added a typed `pricing` command whose
`PRICING` block in `journey.js` reads `Compass    $7.99/mo` and
`7-day free trial`. Both numbers are owned by `BILLING_PLAN` in
`packages/core/src/constants/billing.constants.ts`
(`DISPLAY_PRICE.amount: 799`, `interval: "month"`, `TRIAL_LENGTH_DAYS: 7`).
Every other user-facing site derives from them, including
`CheckoutCelebrationModal`, `PlanSection`, `TrialStartAsk`,
`formatTrialStartPriceLine` (`$7.99/mo after 7 days`), and
`stripe.service.ts`, which passes `TRIAL_LENGTH_DAYS` as Stripe's
`trial_period_days`, so it is the trial the account actually gets. The
landing command was the only one holding its own numbers.

This is the 2026-12-01 finding returning. That sweep pinned
`gamebook.story.js` with `landing-pricing-copy.test.ts` (#5412). #5434
deleted the story and the test; the 2026-12-04 ledger said the homepage
quoted no price, interval or trial length anywhere, and "if a price ever
returns to this page, that test is the thing to restore with it." #5471
returned the numbers. `e2e/onboarding/homepage.spec.ts` asserts the
literal `$7.99/mo`, so a copy change fails CI but a `BILLING_PLAN` change
does not: the same hole that let the 2026-12-01 drift exist.

Closed mechanically rather than by refactor, same as #5412 and the
2026-12-04 week-grid pin. `journey.js` is a non-module script copied to the
build verbatim, so it cannot import the constants, and the churn guard
already lists it off limits (#5436, 2026-12-04). The restored test reads
the paid Compass line and the trial clause out of the `PRICING` template
and compares them to the owning constants. Values, not the sentence: the
copy can be reworded freely, and only the price, interval and trial length
are pinned. Guest `$0` and self-host `$0` have no owner in `BILLING_PLAN`
and are left alone. Behavior identical, test-only, no product copy
changed.

Areas examined and deliberately kept:

- **#5471's start menu, other than the pricing literals.** `menuChoice`
  restates `{ 1: "about", 2: "demo", 3: "pricing" }` next to HTML keycaps
  and `data-menu-command` on the same three buttons. They agree today.
  Click uses the data attribute, so the buttons own the click path; the
  object is only for typed digits. Folding them means teaching a
  non-module script to parse its own DOM, on a page still being rewritten
  daily, and `journey.js` is off limits under the churn guard. Not a live
  disagreement. `KNOWN_COMMANDS` vs the `HELP` text is suggestion copy
  versus help copy, same class as the 2026-12-07 catalog `1-9` keep.

- **#5472's Alt+L / Alt+R / Alt+C chords.** Advertised in HTML
  (`aria-keyshortcuts` and keycaps) and handled in `journey.js` by
  `event.code` (`KeyL`, `KeyR`, `KeyC`). They agree today, and they are
  landing-only: there is no `KEYMAP` owner to drift from. Mac visual
  keycaps swap to `⌥` while `aria-keyshortcuts` stays `Alt+L`, which is
  the same hardcoded-ARIA convention the 2026-12-09 entry closed
  repo-wide. `journey.js` is off limits. Not the EventJumpCoach case,
  which named a real app binding and attached the wrong effect.

- **#5473.** Superseded the same day by #5478, which deleted
  `useHoverShiftDigitPick.ts`. Not a lead.

- **#5475 (man page + demo video).** Copy change: dropped a Microsoft
  Teams claim Compass does not support, and lazy-loads a YouTube embed on
  demo completion. No restated rule. Off limits for taste on `journey.js`.

- **#5476 (past-week history reads).** `PAGE_SIZE` 25 → 500 is a page
  budget, not a copy of another constant (`CHANGE_FEED_PAGE_SIZE` is 100
  and a different pipeline). `pageSize` is now a parameter so the db test
  can keep exercising multi-page merges. `skipBeforeMs` uses `86_400_000`,
  which is the repo's usual day-in-ms literal, not an export being
  drifted from. `occurrence-projection.ts` is off limits (#5461, three
  days ago).

- **#5478 (`useCalendarOnlyShortcut`).** The 2026-12-07 entry closed
  #5455/#5459's digit and only-calendar feature; this commit changed that
  behavior, so it was re-read. Shift+digit is now sidebar-wide, owned in
  one hook that feeds both the listener and the row keycaps from the same
  `onlyOrder` / `PICK_KEY_LABELS` pair (`PICK_KEY_LABELS` still re-exports
  the core constant). Mod+digit stays per-section in
  `useCalendarDigitPick`, which is a different gesture. Hold-Shift chips
  reuse `useModHoldHintShortcut` with `modifier: "Shift"` rather than a
  second hold engine. The `isShiftedDigit` early return in
  `useShiftHoldEventHints` is a yield so typed-time never claims
  Shift+digit, not a restated pick rule, and that file is off limits
  (#5372). The pulse still advertises `["Shift", "1-9"]`, which the
  2026-12-07 entry already judged as pill copy.

- **#5479 (overlap cascade wrap).** Uses `DECK_CASCADE_INDENT_RATIO`
  rather than a literal, and adds the required overlap scenario without
  loosening any other floor. The e2e `CASCADE_INDENT_RATIO = 0.15` mirror
  predates this window and was not re-opened.

## 2026-12-09

One finding, one PR: the event jump coach taught `f` with the legend's
description (see below). The window the 2026-12-08 entry did not cover is four
merges: #5466 (that sweep's own output, excluded), #5467 (a dependency bump),
#5468 and #5469. Gate step 1 was clean on all three detectors before the
finding: `bun knip` reports no unused files or exports (the same three standing
config hints), `bun lint` passes every rule, `bun type-check` passes. Deepened
to 300 commits with `git fetch --deepen=300` before trusting the churn guard,
per the 2026-11-28 note.

**The finding.** #5468's `EventJumpCoach.tsx` closed with a hardcoded
`<ShortcutKeycap keyToken="f" />` and the copy "shows every shortcut", in both
the visual line and the `sr-only` line. Two things were wrong with one string.
`f` is `KEYMAP.eventJump.bareLetter`, whose registry entry `focus-shift-hold`
is labeled "Flash jump keys"; the thing that shows every shortcut is
`other-shortcuts`, labeled "Toggle shortcuts" and bound to `?` and `/` in
`useSidebarShortcuts.ts`. "Every shortcut" is this repo's settled phrase for
that legend, not for the jump keys: the demo seed says "press ? for every
shortcut" and `game.tasks.ts` says "The legend lists every shortcut". So the
coach's one "anytime" lesson, shown to every first-time clicker who has not yet
reached Explorer, named a real key and attached the wrong effect to it. A user
who followed it pressed `f` expecting the searchable legend and got a flash of
jump keys.

The literal was also the drift class in its own right: the keycap restated a
constant that `KEYMAP` owns, so retyping the jump key would have left the pill
advertising `f` with no warning. Fixed both at once. The copy now reads "shows
every event's jump key" and the keycap derives from `KEYMAP.eventJump`, so the
rendered key and the bound key cannot disagree. Behavior preserving: no
binding, gate, telemetry or storage key changed. The same string lived in three
more places, each updated: the component's `sr-only` line, the
`EventJumpCoach.test.tsx` assertion, and the `mouse-teaches.spec.ts` e2e
assertion, plus the pill-copy table in
`docs/frontend/contextual-pointer-guidance.md`. That an e2e spec asserted the
wrong sentence is why the error survived review: the tests pinned the copy
without checking it against the binding.

Areas examined and deliberately kept:

- **`aria-keyshortcuts` as a hardcoded string, repo-wide.** #5469's new button
  carries `aria-keyshortcuts="Meta+Alt+Enter Control+Alt+Enter"` next to
  keycaps that derive from `APP_SHORTCUT_BINDINGS.editSaveThisOnly`, which
  reads like the same drift the finding above fixes. Chased it and left it:
  this is the convention at every one of ~10 call sites, including the sibling
  Save button four lines up, which predates this window, and the two sites that
  do compute it (`CopyButton`, `LifeGridRow`) build it from props rather than
  from a shared helper. There is no owner to drift from, so closing it means
  introducing a hotkey-to-ARIA helper and converting ten call sites across two
  apps: a repo-wide convention change, outside a sweep's one-PR budget and not
  a correctness defect today. Worth a human's decision, not a sweep's.

- **#5469's `canSaveThisEventOnly` threading.** The 2026-12-08 entry closed the
  question of this flag's derivation and declined to thread the save context
  into `EventForm`. #5469 changed that code, which re-opens the entry on its
  own terms, so it was re-read: the component still derives the flag exactly
  once and now passes the same value to three consumers (the button, the new
  `useAppShortcut` gate, and the cmd store for the palette row). That is one
  owner with three readers, which is the shape the entry wanted. The residual
  it named, that the flag ignores `isRecurrenceScopeEditAskDeclined`, is
  unchanged and still cosmetic.

- **#5469's shortcut plumbing.** The new binding lands in
  `APP_SHORTCUT_BINDINGS` with its keycaps derived via `hotkeyKeycaps`, is
  registered in `REGISTRY_RUNTIME_KEY_SOURCES`, and appears in both
  `shortcuts.registry.ts` (via `B.editSaveThisOnly.keycaps`) and
  `shortcuts-catalog.json`. The catalog's `["Mod","Alt","Enter"]` is the JSON
  mirror the 2026-12-07 entry already judged to be help copy rather than a
  derived value. `listEventFormActions` pushes the row conditionally instead of
  filtering a literal list afterward. Nothing to own.

- **#5468's remaining surface.** `useEventJumpLabelProgress` is a new 34-line
  hook, but it observes keys only and documents why it captures on `window`
  ahead of the jump hook's `document` listener; it duplicates no existing
  matcher. `PointerHint.tsx` keys the coach by `pulse` so each click restarts
  the steps, and the `coach` flag on `latestAttempt` is what lets other intents
  replace a coach that otherwise stays up. `shouldCoachEventJump` composes the
  three existing gates (`readEventJumpCoachLearned`,
  `hasReachedExplorerShortcutLevel`, `arePointerHintEnvironmentGatesClosed`)
  rather than restating any of them. The new storage key and `ProductEvent`
  member are registered in the owning constant files, and the test reset helper
  was widened to clear both pointer-hint keys.

## 2026-12-08

No finding, and no code PR. The window the 2026-12-07 entry did not cover is
four merges: #5462, #5463, #5464 and #5465 (#5461 is that sweep's own output
and is excluded; #5463 is a dependency bump). Gate step 1 was clean on all
three detectors: `bun knip` reports no unused files or exports (the same three
standing config hints), `bun lint` passes every rule, and `bun type-check`
passes. Deepened to 350 commits with `git fetch --deepen=300` before trusting
the churn guard, per the 2026-11-28 note.

- **#5464's `canSaveThisEventOnly` (`EventForm.tsx`).** The one candidate in
  the window, chased hardest because it reads like the drift class: the
  component re-derives, as four inline conditions, the question
  `resolveRecurrenceScopeDecision` already answers ("will this save end in the
  'Apply to series?' ask"). Traced both sides branch by branch and they agree
  everywhere that matters. `getSaveContext` in `SidebarEventDetails.tsx`
  derives `isInstance` and `isRecurring` from
  `editDraft.source.recurrence.kind === "occurrence"`, which is the same test
  the component makes; a guest change widens to `ALL_EVENTS` in the resolver's
  second branch, which is what the component's `!gridDraftGuestsChanged` skips;
  a repeat-rule change leaves `preserve` and lands on
  `THIS_AND_FOLLOWING_EVENTS`, which the component's `preserve` check excludes.
  There is no input where the button renders and the save widens, and none
  where the ask fires while the button is hidden.

  The single residual divergence: the mutation gate in `useEventMutations.ts`
  also requires `!isRecurrenceScopeEditAskDeclined(original.id)`, which the
  component does not consult. After the user has declined the ask for that
  instance, the button still renders and offers to skip a prompt that would
  not have appeared. Clicking it is indistinguishable from Save, so nothing
  behaves wrongly; the cost is one redundant affordance. Closing it means
  threading the save context or the opportunity store into `EventForm`, which
  is a fix larger than the problem: real coupling from the form to a Zustand
  store, bought for a cosmetic case. Keep. Revisit only if the resolver's
  branch conditions change, which is what would make the copy diverge for
  real.

- **#5462 (now line over events while pulsing).** Four lines: `zIndex` becomes
  `pulseNowLine ? ZIndex.MAX : ZIndex.LAYER_2`, with a comment explaining that
  MAX ties resolve in the cue's favor because it renders after the events
  layer. Uses the shared `ZIndex` scale rather than a literal. Nothing to own.

- **#5465 (shortened hide/show menu label).** Copy change, `"Hide event"` to
  `"Hide"`. Audited the 14 deleted test lines for weakened coverage, since
  that is an anti-pattern: every one is the same assertion reflowed onto one
  line after the shorter name fit. Assertion count and intent unchanged.

- **The sweep's own cadence and bar (reported to the owner).** Not a code
  finding, and the thing most worth recording from this run. The sweep has
  touched `judged-fine.md` 12 times between 2026-11-26 and 2026-12-08, against
  96 first-parent merges: an eighth of everything landing on `main` is sweep
  output, and 10 of those 12 changed code. Most changed very little of it:
  #5389 was one line in `life-math.ts`, #5369 three lines in
  `LifeWeekEvents.tsx`, #5381 nine lines in `plain-text-description.ts`, each
  carrying a 50-150 line test file and a ledger entry. The skill's own
  standard is that one finding is a normal *week* and none is equally normal;
  this is closer to one per day. That is the churn failure the skill was
  written to stop, re-emerging in a different shape: not repeat edits to one
  cluster, but a daily quota of small "own the X" refactors on code that was
  already correct. `tech-debt-sweep-routine.md` predicted the cause (a daily
  trigger over a window that never holds a day's worth of debt) and names the
  remedy as an owner action, since the trigger lives in the Claude app and not
  in this repo. Today's window, four merges of which one was a dependency
  bump, is the evidence. No code PR today is the correct result, not a quiet
  one.

## 2026-12-07

One finding, one PR: the occurrence-schedule rule had two implementations
(see below). The window the 2026-12-06 entry did not cover is #5444 and
#5446 to #5460 (#5445 is that sweep's own output and is excluded; #5447 is
docs, #5446 and #5457 are dependency bumps). Gate step 1 was clean on all
three detectors before the finding: `bun knip` reports no unused files or
exports (the same three standing config hints), `bun lint` passes every
rule, `bun type-check` passes. Deepened to 370 commits with `git fetch
--deepen=300` before trusting the churn guard, per the 2026-11-28 note.

**The finding.** `occurrenceScheduleAt` existed twice: sync's private
`shiftSchedule` in `occurrence-projection.ts` (five call sites) and a
same-named copy #5454 added to `local.event.repository.ts`. #5454 fixed the
same thisAndFollowing fallback in both halves of one commit, which is the
evidence that the rule has one intent and no home. Moved to
`packages/core/src/util/event/occurrence-schedule.ts`, beside its sibling
`shift-series-schedule-by-occurrence-edit.ts`. The copies had already
drifted on the all-day length: sync compared two UTC-pinned instants, so
dayjs applied the pair's UTC-offset delta and a span crossing a DST
boundary came back a day short, while the web copy compared local midnights
where the offsets cancel. Neither engine changes behavior today (sync runs
under UTC, browsers hit the cancelling path), so this is the drift class,
not a live bug.

Areas examined and deliberately kept:

- **#5455 and #5459, the calendar digit and only-calendar feature.** The
  largest diff in the window and the one most likely to carry a restated
  rule, so it was chased hardest. It is the opposite: `KEY_FALLBACK_INDEX`
  in `digit-pick.util.ts` is explicitly *derived* from `PICK_KEY_LABELS`
  with a comment saying why, `PICK_KEY_LABELS` itself is owned in
  `@core/shortcuts/digit-pick.constants`, and `applyClientVisibility`
  validates `onlyCalendarId` against the list rather than blanking the grid.
  `rowKeyFor`/`pickKeyFor` share one lookup instead of two.

- **`"1-9"` in `shortcuts-catalog.json` vs the 12-key pick engine.** The
  catalog advertises `['1-9']` for `focus-calendar-digit` and
  `['Shift','1-9']` for `focus-calendar-only`, while the engine maps twelve
  physical keys (`1-9`, `0`, `-`, `=`) to the first twelve rows, and
  `edit-pick-by-number` in the same file spells all four groups out. This
  looks like the drift class and was chased, but it is not one to fix here:
  the catalog is user-facing help copy, "1-9" is its abbreviation
  convention for a digit range, and how much of the range to advertise is a
  copy decision rather than a correctness one. Deriving JSON keycaps from a
  TS constant would also be a fix larger than the problem.

- **`shortcutKey` overrides in `CalendarRow`'s `pulseClickTaughtShortcut`
  calls.** `["Mod", "1-9"]` is passed where the catalog entry says
  `["1-9"]`, which reads like a disagreement. It is not:
  `PulseClickTaughtShortcutOptions.shortcutKey` is documented as
  "Overrides registry keycaps for the pill", and the two-step teach
  (Mod+digit to reach the account list, then the row digit) is what the
  pill is meant to say.

- **#5449, the weekly-review Resend template.** A simplification, not debt:
  it removed the local-render branch and made
  `WELCOME_STEP_TEMPLATE_ALIAS` total (`Record<WelcomeStepKey, string>`),
  dropping a `| null` and its `?? undefined`. Checked whether
  `renderWelcomeEmail` was stranded by it; it is not, with two live callers
  in `email-dispatch.service.ts` and the `email-preview` script.

- **#5460, reflections with available calendars.** Replaced a
  `connectionsReady` gate with a per-calendar filter. Checked for the dead
  path this kind of change leaves behind: `calendar_needs_attention` and
  `connectionsReady` have no remaining references anywhere in the repo, so
  the failure reason was removed cleanly rather than stranded.

- **#5458, the booking footer owner link.** Added an `isOwner` branch and
  hoisted the shared Tailwind string into `FOOTER_LINK_CLASS` in the same
  change. Already factored.

- **#5450's `verify.ts` change.** Audited because it touches the
  verification harness, where loosening is an anti-pattern. It removes a
  genuine duplicate: `test:a11y` re-ran the `e2e/accessibility` specs that
  `test:e2e` already covers, about 74 specs twice. Coverage is unchanged.

- **#5444 (sidebar month picker) and #5448, #5451, #5452, #5456 (mobile
  homepage).** Off limits under the churn guard: #5338 refactored
  `Sidebar/MonthPicker/` on 2026-11-22 and #5436 refactored
  `src/landing/` on 2026-12-04, both inside 30 days. Not examined for the
  taste classes, by rule.

- **Repo-wide.** `bun knip` reports no unused files or exports; `bun lint`
  passes every rule, including the Tailwind semantic-color, barrel, and
  locator checks; `bun type-check` passes. `bun test:web` is green (837
  pass, 0 fail).

## 2026-12-06

No finding, and no PR. The window the 2026-12-05 entry did not cover is two
merges: #5440 and #5443. (#5439 is that sweep's own output and is excluded;
#5441 and #5442 are issues, not PRs, so the numbering gap is not a gap.) Gate
step 1 was clean on all three detectors: `bun knip` reports no unused files or
exports (the same three standing config hints), `bun lint` passes every rule,
and `bun type-check` passes. Deepened to 353 commits with `git fetch
--deepen=300` before trusting the churn guard, per the 2026-11-28 note.
`bun test:web` is green (836 pass, 0 fail) and CI on `f3105d1` is green
(`verify` and `e2e` both success).

- **#5443 (provider create onto an imported identity row).** Examined for the
  duplication class and it is the opposite: the E11000 recovery was factored
  into one `putCreatedProviderEvent` in `provider-command.internal.ts` and both
  writers that need it (`executeProviderCreate` and
  `executeProviderSeriesFollowingUpdate`) call it instead of `deps.events.put`,
  and the duplicate-key test itself is the shared
  `isDuplicateKeyError` from core rather than a re-read of the Mongo error
  shape. Nothing restated, nothing to fold.

- **#5440's `LIKELY_AFTERNOON` rule.** `^[1-6](\d{2})?$` is the kind of rule
  that is usually restated somewhere, so it was chased: it has exactly one
  owner and one production call site (`resolveQuickTimeStart`, used once in
  `useShiftHoldEventHints`). The two places that could have carried a second
  copy do not. `quickTimeSequenceForHour` always emits an explicit `a` or `p`,
  so the slot chips force the half and never depend on the bare-digit rule, and
  `QuickTimeIndicator` echoes the raw digits padded with `_` rather than
  previewing a resolved time. So there is no second site that has to agree with
  the regex, and the regex matches its own doc comment at every boundary
  checked ("12" is noon, "16" is 16:00, "1245" is 12:45, "0245" stays morning).

- **The event form's AM/PM inference vs quick-time's.** Two places now decide
  the half of the day for a bare hour, which looks like the duplication class
  but is not: `parseUserTime` infers from a current value, which the form field
  has and this shortcut deliberately does not. Different inputs, different
  intent, and they would diverge under the next requirement. Folding them would
  couple the shortcut to the form's committed value. Keep.

- **`isEventIndex` restating `filterHintsByPrefix`.** The block #5440 added to
  `useShiftHoldEventHints` matches hints with a raw
  `assignment.hint.startsWith(...)` while `assign-shift-hint-keys` owns
  `filterHintsByPrefix`, which is the identical `startsWith`. Identical, so
  there is nothing to diverge: swapping it in is taste. Traced the buffer/burst
  pair anyway, since the check tests `${dayPrefix}${burst}` while the
  `matchDayJumpKeystroke` call below it tests `${buffer}${key}`: those agree
  because the buffer is the day prefix plus the digits already in the burst, and
  the one case that desyncs them (a digit arriving after the 800 ms burst
  window) shortens the burst below the `length >= 2` guard rather than
  mismatching. Also off limits under the churn guard: a `refactor` commit
  touched this file inside 30 days, and Gate step 1 is clean.

- **A single digit that indexes no event waits for `Enter`, `a` or `p`.** The
  `burst.length >= 2` guard means "f" then "7" on a one-event Friday commits
  nothing on its own. That is the product decision #5440 is making about
  ambiguity, not a gap.

- **`microsoft-graph-request.test.ts` fails on this machine, and that is the
  Bun pin, not `main`.** Worth writing down so the next sweep does not re-derive
  it. "attaches HTTP status and content-type when the JSON body is not
  parseable" asserts the message is `Failed to parse JSON`; Bun 1.4.4 throws
  `JSON Parse error: Unrecognized token '<'`, while the repo pins
  `bun@1.3.14`, which produced the former. The runner already prints
  `warning: running bun 1.4.4, repo pins bun@1.3.14`, CI installs 1.3.14 in
  every workflow, and CI is green, so this is an environment mismatch the repo
  already self-documents and not a red `main`.

  Two residuals a human may want, neither admissible here (both predate the
  window by three weeks, in #5244 on 2026-11-12, and Gate step 1 is clean):
  the assertion pins a string owned by Bun rather than by Compass, so a Bun
  bump breaks it with a message that will not point at the cause; and the test
  spends 1+2+4+8 = 15 s of real backoff, because a 502 is retryable and no
  `sleep` is injected, which is 15 s on every `test:sync:fast` run for a test
  that only means to assert the error's shape. Both are one-line fixes tied to
  the Bun-pin decision, so they belong to a person, not to a sweep spending its
  budget outside its window.

### A pattern in the sweep's own behavior

Third consecutive run to say this, so it is now the most useful thing the sweep
has to report: **the daily schedule is producing degenerate windows and should
move to weekly.** The 2026-12-04 entry recommended it, 2026-12-05 repeated it
and called itself "the cost of not making the change yet", and today's window
was two merges, of which one is a dependency-free sync fix and one a shortcuts
fix. A seven-day calendar window now holds 50 merges of which 48 are closed by
earlier entries. The change needs a person (the Routine's cron), which is why
three ledger entries have not fixed it; it is being escalated to the user
directly this time rather than recorded a fourth time.

This run is also mild evidence for the 2026-12-05 read that the sweep's value
is catching restated rules in last week's merges rather than cleaning old code.
Both of #5440's candidate rules were chased on that theory and both turned out
to be single-owner, which is the theory working, not failing.

## 2026-12-05

One finding, shipped as the week-paging page-set derivation. The window the
2026-12-04 entry did not cover is four merges: #5427, #5436, #5437 and #5438.
#5436 is that sweep's own output and is excluded. Gate step 1 was clean on all
three detectors before the change: `bun knip` reports no unused files or
exports (the same three standing config hints), `bun lint` passes every rule,
and `bun type-check` passes. Deepened to 350 commits with `git fetch
--deepen=300` before trusting the churn guard, per the 2026-11-28 note.

- **The finding: `pagedWindowStart` re-implemented which offsets
  `computeVisibleWindowOffset` can produce, and the two disagreed, so J paged
  the week view backwards in time.** `computeVisibleWindowOffset` owns the page
  set: `min(floor(anchorIndex / count) * count, 7 - count)` over the seven
  anchor days, which for three columns is `{0, 3, 4}` (Sun, Wed, Thu), for five
  `{0, 2}` and for six `{0, 1}`. #5437's `pagedWindowStart` restated that set as
  a condition instead of reading it: `offset % visibleDayCount !== 0 && offset
  !== lastPage` meant "not a page". That admits every multiple of the column
  count, including the ones **past** `lastPage`, which are not pages. For those
  the forward branch then clamps with `Math.min(offset + visibleDayCount,
  lastPage)` and lands on an offset lower than the one it started from.

  Reachable, and the symptom is that "next week" moves the calendar into the
  past. `shiftViewByDay` sets the anchor to `start.add(days, "day")` with no
  bound, and it is reached two ways: the Shift+J / Shift+K day-shift shortcuts
  in `useWeekShortcutOwner`, and `onCrossed`, the Shift+Arrow nudge that carries
  an event across the window edge. Six day-shifts forward from Sunday on a
  six-column viewport puts the anchor at offset 6; pressing J then moved the
  window from Sat..Thu to Mon..Sat, five days backwards, in the same week.
  Enumerated over all seven widths and all seven offsets, five pairs regressed:
  count 2 at offset 6 (-1d), count 3 at offset 6 (-2d), count 4 at offset 4
  (-1d), count 5 at offset 5 (-3d) and count 6 at offset 6 (-5d). Before #5437
  `pageWindow` was `start.add(direction * visibleDayCount, "day")` and none of
  them could happen, so this is new.

  Unguarded in every direction. #5437's four `pagedWindowStart` tests pin page
  offsets and one hand-shifted offset (Monday at five columns, offset 1, which
  is not a multiple of 5 and so takes the correct branch); none of the five
  broken offsets is covered, and `useWeek.test.tsx` asserts paging only from
  week-aligned anchors.

  Closed by derivation rather than by correcting the condition, which is the
  same choice the 2026-12-04 `journey.js` pin made for numbers that cannot be
  imported: here they can be, so the duplicate is removed outright. A private
  `weekPageOffsets` enumerates `computeVisibleWindowOffset` over the seven
  anchor days and dedupes, and `pagedWindowStart` looks its offset up in that
  list and steps to the neighbour, crossing weeks at the ends. There is no
  second copy of the page arithmetic left to drift: change the owning formula
  and paging follows it. Behavior is identical on every page offset, checked
  against the old implementation for all seven widths, and the only change is
  that the five non-page offsets now take the hand-shifted branch and move
  forward by the column count, which is what the function's own doc comment
  already said they should do. Two tests pin it: one asserts paging is monotonic
  across all 49 width-and-offset pairs, and one pins the step between pages
  against `computeVisibleWindowOffset`'s own image, so a future divergence
  fails rather than silently inverting a direction. The monotonic test fails on
  the pre-change implementation with exactly the five pairs above.

  Churn guard: no `refactor` commit has touched `week-window.util.ts` or
  `useWeek.ts` in 30 days. Their history is #5283, #5405 and #5437, a chore and
  two fixes. The ledger's only prior entry on this file is the 2026-12-01
  `weekViewDateString` entry (#5405), a different function, and it is not
  re-opened.

- **`computeVisibleWindowOffset`'s own change in #5437** (centred-and-clamped
  to floor-paged). Examined as a behavior change rather than debt and kept: it
  is the product decision #5437 exists to make, the e2e expectations moved with
  it, and `anchorDateForWindowOffset` was deleted rather than left orphaned
  (`knip` agrees).

- **#5437's deletion of the round-trip test.** The old
  `computeVisibleWindowOffset` / `anchorDateForWindowOffset` round-trip test
  went with the function it exercised, correctly. The replacement pins the seven
  offsets by literal, which is the right size for a one-expression function; the
  gap it left was the paging direction, which is what the finding above closes.

- **#5436** (`journey.js` / `landing-week-grid.test.ts`). The 2026-12-04
  sweep's own output, so not a lead.

- **#5427 and #5438.** Dependabot bumps of `msw` (2.15.0 to 3.0.8) and a
  `dompurify` patch across `package.json` and `bun.lock`. Not leads. `msw` is a
  major, so `bun test:web` was run over the whole Week view (243 tests, all
  passing) as a smoke check rather than taken on trust.

### A pattern in the sweep's own behavior

The 2026-12-04 entry recommended leaving the seven-day prompt alone and moving
the **schedule** to weekly, and that recommendation still stands and still
needs a person. This run is the cost of not making the change yet: the calendar
window held 50 merges, 46 of them already closed by earlier entries, leaving
four, of which one was a prior sweep's output and two were dependency bumps.

What is new is where the finding came from. Both of the last two findings are
the same shape, and neither is a refactor: a number or a rule owned in one
place and restated as a literal condition somewhere that has to agree with it
(#5434's grid range, #5437's page set). That is the ledger's strongest class,
and both arrived inside a same-day fix to a surface under active iteration,
not in old code. The useful read is that the sweep's value here is **not**
cleaning up old code, which is consistently judged fine; it is catching
restated rules in last week's merges. A weekly schedule does not weaken that,
since both findings would still have been in a weekly window.

## 2026-12-04

One finding, shipped as the landing week-grid pin. The scheduled prompt asks
for the last 7 days, so the window was read against the ledger rather than the
calendar: #5417, #5423, #5424, #5425, #5426, #5429, #5430, #5431, #5433, #5434
and #5435 are the merges the 2026-12-03 entry did not cover. #5432 was that
sweep's own record and is excluded, and everything through #5428 is closed by
the 2026-12-03 and earlier entries and was not re-opened. Gate step 1 was clean
on all three detectors: `bun knip` reports no unused files or exports (the same
three standing config hints), `bun lint` passes every rule, and `bun type-check`
passes. Deepened to 369 commits with `git fetch --deepen=300` before trusting
the churn guard, per the 2026-11-28 note.

- **The finding: `journey.js` re-implemented the homepage week grid's visible
  day range as literals, and nothing tied them to the stylesheet that owns it.**
  `crt.css` lays the grid out entirely from two custom properties on
  `.week-backdrop`: `--columns: 7` and `--day-offset: 0` at the top level,
  `--columns: 3` and `--day-offset: 3` inside `@media (max-width: 540px)`, and
  every card's `inset-inline-start` is
  `(var(--day) - 1 - var(--day-offset)) * 100% / var(--columns)`. So the days on
  screen are exactly `[--day-offset, --day-offset + --columns - 1]`: Sun to Sat
  wide, Wed to Fri narrow. #5434's demo has to know the same range to decide
  where a draft may go, and it carried its own copy of it in four places:
  `matchMedia("(max-width: 540px)")`, `narrowGrid.matches ? 5 : 6` in
  `refreshGuide`, `min = narrowGrid.matches ? 3 : 0` with
  `max = narrowGrid.matches ? 5 : 6` in `act`, and
  `Math.min(5, Math.max(3, draft.day))` in the `change` listener.

  Unguarded in every direction, and confirmed by construction: no test reads
  `crt.css` at all (`copy-static-assets.ts` only copies it), and
  `e2e/onboarding/homepage.spec.ts` asserts the demo's transcript and step
  counter, not where the card sits in the grid. Its 320px case taps through
  Thu to Fri, both of which stay on screen under a drifted offset, and it never
  asserts the draft's position, so a divergence passes. The symptom is specific:
  move the breakpoint in the stylesheet alone and between the two values the JS
  believes the grid is wide while the CSS has already narrowed it, so a draft
  nudged left off Wed renders at `--day - 1 - 3 = -2` columns, outside the grid.
  The card simply vanishes from the week, the demo cannot be finished, and
  `panDraftOnMobile` measures a card that is not on screen. Change
  `--day-offset` on its own and the same thing happens at the other edge. This
  is the `WEEKS_PER_ROW` shape on the top of the funnel.

  Closed mechanically rather than by refactor, following the 2026-12-01 landing
  pricing and 2026-12-02 demo-seed precedents. `crt.css` is plain CSS and
  `journey.js` is a non-module script, both copied to the build verbatim, so
  neither can import a shared constant; reading the custom properties back out
  of `getComputedStyle` at runtime would trade a latent divergence for new
  startup code on a page that is being iterated daily. Instead `journey.js`
  names the five numbers once (`NARROW_BREAKPOINT_PX`, `WIDE_FIRST_DAY`,
  `WIDE_COLUMNS`, `NARROW_FIRST_DAY`, `NARROW_COLUMNS`) and derives the range
  from them through `firstVisibleDay`/`lastVisibleDay`, and
  `landing-week-grid.test.ts` reads both files and compares those numbers to the
  stylesheet's own. Values, not layout: the breakpoint and the range can change
  freely as long as both files change together. Behavior identical by
  construction, every call site resolving to the number it already held; the one
  deliberate change is that the `change` listener now clamps unconditionally,
  which is the identity on the wide range for any day in 0 to 6. Confirmed to
  fail in all five drift directions (the breakpoint from either side, either
  file's narrow range, the stylesheet's wide range) and to pass against the real
  values.

  Churn guard: no `refactor` commit has touched `journey.js` or `crt.css` in 30
  days. Their history is #5262, #5263, #5264, #5267, #5268, #5274, #5402,
  #5407, #5410, #5411, #5413 and #5434, all feat or fix.

- **`landing-pricing-copy.test.ts`, deleted by #5434.** The 2026-12-01 sweep's
  own output, so normally not a lead, but a merge deleting a sweep's pin
  deserves the check. It was correct: the test's own failure message says
  "Remove this test with the copy", `gamebook.story.js` is gone, and the new
  homepage quotes no price, interval or trial length anywhere (`\$[0-9]` and
  `trial|month` both find nothing across `src/landing/`). Pricing moved behind
  the `/pricing` link in the footer. Nothing to restore; if a price ever returns
  to this page, that test is the thing to restore with it.

- **The landing terminal surface** (`journey.js`, `crt.css`, `index.html`).
  #5434 is the sixth PR in five days on a homepage that launched last week,
  rewriting the story graph into a three-step guided demo, replacing 935 lines
  of CRT styling and self-hosting two fonts. The 2026-12-01 entry closed this
  surface as product and visual iteration, and that still holds for everything
  except the numeric divergence above, which is the same exception the pricing
  pin was. Named rather than re-opened: `run()`'s `open` case re-queries
  `document.getElementById("open-calendar")` though the `openCalendar` const
  already holds that element. That is taste on a file someone is plainly still
  shaping, and #5435 landed on it hours after #5434.

- **`revive` on `ProviderPatchInput`** (#5433). Reported to a human rather than
  shipped, because the fix changes behavior. The new flag is set unconditionally
  by `provider-command.occurrence.ts:299` for any provider, and only
  `GoogleEventWriter` honors it (`google-event-writer.adapter.ts:306`, adding
  `status: "confirmed"` to the patch body). `MicrosoftEventWriter` and
  `AppleEventWriter` accept the input and ignore the flag. Apple cannot reach
  the branch: its `fetchInstanceAt` matches only `read.kind === "event"` and
  falls back to `synthesizeInstanceFromMaster`, so it never returns a
  cancellation. Microsoft can: `fetchInstanceAt` returns
  `normalizeMicrosoftEvent(match, …)`, which returns `kind: "cancellation"`
  whenever Graph reports `isCancelled` on the occurrence, which is what an
  organizer cancelling one instance of a meeting produces. The patch then
  succeeds without clearing the cancellation and the command commits a local
  override saying the occurrence is live, which the next pull tombstones again.
  Before #5433 that path failed loudly with `permanentProviderError`. The
  divergence is real but the symptom is not reproducible from here: Graph may
  well reject the patch of a cancelled occurrence on its own, and nothing in the
  recorded corpus covers it. The repair is a writer capability (per the
  no-provider-branching rule) plus a decision about what Compass should do when
  a provider cannot revive, which is a product call. The existing port already
  documents flags other adapters ignore (`providerManaged`, `colorOnly`), so the
  pattern itself is accepted; what is missing is a contract case. The
  `__contract__` writer canary covers stale versions only.

- **The quick-time chips' 12-hour notation** (#5431). `quickTimeSequenceForHour`
  now advertises `9a`/`12p`/`5p` where it advertised `0900`, and what the chip
  teaches has to agree with what `resolveQuickTimeStart` does when the user
  types it. Examined as a producer/consumer pair and kept: both live in
  `quick-time.util.ts`, one module, so there is no second owner to drift from,
  and the agreement holds today. Checked all 23 advertised hours round-trip
  through `resolveQuickTimeStart` (hour 0 has no chip): every one lands on its
  own hour, including the `12 % 12 || 12` noon case and the `TYPED_TIME`
  `^\d{1,4}[ap]?$` bound. The existing test pins five hours by literal, which is
  the right size for a two-line generator.

- **The invitee branch in `guestResponseForEvent`** (#5430). Its
  `needsAction`/`tentative`/`declined` switch sits next to the host roll-up's
  three `some`/`every` checks over the same statuses, which looks like one rule
  written twice. It is two rules: "what did I answer" and "what did my guests
  answer", and they change for different reasons, the roll-up already having its
  own precedence order. Collapsing them would couple the invitee card to the
  host card. The switch could be `self.responseStatus !== "accepted"` since
  `GridGuestResponseState` happens to be exactly the three non-accepted
  statuses, but that coincidence is not a rule either type states.

- **#5429's `seriesPatch`** (`projectRecurringEdit.ts`). A one-condition
  widening with the mechanism in the comment and two new tests. Nothing behind
  it.

- **#5435's showcase queueing** (`app.bootstrap.tsx`). Reads the owning
  `hasSeenShortcutShowcase()` and `markShowcaseInProgress()` from
  `showcase.storage` rather than touching the key itself, which is the correct
  side of the boundary, and leaves the gates to `RootShell`.

- **#5417, #5423, #5424, #5425 and #5426.** Dependabot bumps of the IndexedDB,
  React, TanStack Query, tiptap and Playwright groups across `package.json` and
  `bun.lock`. Not leads.

### A pattern in the sweep's own behavior

The 2026-11-23 and 2026-12-03 entries both told a human that the cadence, not
the one-PR cap, is the lever, and asked for a weekly sweep over a week of
merges so that real candidates and the bar land in the same run. **The prompt
already asks for seven days; the schedule is what fires daily.** This run read
"commits and pull requests from the last 7 days" against the ledger: the window
holds 50 merges, 38 of them already closed by the 2026-12-03 entry and the ones
before it and 1 of them that entry's own record, leaving the 11 swept here. It
is also the first window in this ledger to hold a merge large enough to carry
structural debt, and the finding is in it: #5434 adds 1,570 lines and deletes
1,157. The eight single-PR days before it were windows of one to six small
merges.

So the recommendation is now concrete rather than a preference: leave the prompt
as it is and move the schedule to weekly. The ledger's de-duplication already
makes a seven-day prompt safe to run against a daily schedule, which is why
this run cost nothing extra, but it also means a daily schedule spends a run
per day on a window that is usually already closed. A person still has to make
that change; a sweep should not edit its own schedule.

## 2026-12-03

No finding. Swept the six merges that landed after the 2026-12-02 ledger:
#5418, #5419, #5420, #5421, #5422 and #5428. #5416 was that sweep's own output
and is excluded, and everything through #5415 is closed by the 2026-12-02 and
earlier entries and was not re-opened. Gate step 1 was clean on all three
detectors: `bun knip` reports no unused files or exports (the same three
standing config hints), `bun lint` passes every rule, and `bun type-check`
passes. Deepened to 357 commits with `git fetch --deepen=300` before trusting
the churn guard, per the 2026-11-28 note.

- **`connections: undefined` as "unknown" against `[]` as "confirmed none"**
  (#5422). Examined hardest, because it is the shape the sweep ships most
  often: `user.profile.contracts.ts` now documents the distinction, the
  `ConnectCalendarPrompt` honors it, and the other fifteen readers flatten it
  with `state.current?.connections ?? NO_CONNECTIONS` in
  `selectSyncConnections`. That is not a drifted copy. Before #5422 the
  backend sent `connections: []` during a Sync outage, so every one of those
  fifteen sites sees exactly the value it saw before and behaves exactly as it
  did; #5422 changed the wire and the one surface that cared, deliberately
  leaving the rest. Teaching the other readers the difference would change
  behavior on the connection banner, the sidebar status bar, the calendar
  list, the settings panel, transient sync polling and the default target
  calendar, which is six product decisions about what to show during an
  outage, not debt. Named rather than closed: if a second surface ever needs
  "unknown", `selectSyncConnections` is where the distinction has to be
  reintroduced, and that is the place for a future sweep to look.
- **The `email-layout` lint rule's scope** (#5420). The new rule scans
  `packages/backend/src/**` only, so a hand-rolled `<html>` document in
  another package would slip past the guard that PR added. Checked repo-wide:
  the only `<html[\s>]` sites outside tests are the rule's own pattern string,
  two web theme files manipulating `document.documentElement`, and the three
  backend files the rule already allowlists (`email-layout.ts`,
  `email-page.ts`, `reflection-content.ts`). Compass sends mail only from the
  backend, so the narrow scope has no gap to close.
- **`onCommit = onDismiss` on `TimezonePickerDialog`** (#5428).
  `TimezoneDialogHost` is the only caller and it passes `onCommit`, so the
  default is never taken today. Removing an optional prop's one-token fallback
  is smaller than the diff that removes it.
- **"Finishing the task should not reopen the palette", in two places.**
  `FeedbackDialogHost.tsx:49` clears the flag after a successful submit and
  `TimezoneDialogHost.tsx:24` clears it after a zone is chosen, each in its
  own two lines. A shared helper for a two-line repeat is a loss. Checked the
  other two palette-opened overlays for a site missing the clear: `AboutModal`
  and `SettingsModal` have no commit path, only a dismiss, so the rule is
  applied everywhere it applies.
- **`SyncResourceRepository.listByConnection` after #5421.** The foreground
  refresh dropped it from `ForegroundRefreshDeps` in favor of the new
  `findCalendarListFreshness` projection, which `knip` cannot see as dead
  because it is a class method. It is not dead: eight production call sites
  remain, including `connection-state-refresh`, `failed-job-requeue`,
  `sync-job-dispatch`, `connection-retention` and the non-foreground path in
  `connection-refresh.service.ts` itself.
- **`isFocused` in `GridTimedEvent` after #5419.** The PR removed the
  `isFocused` prop from `TimedEventCard`, which would normally leave the
  feeding `useState` dead. It does not: lines 95 and 98 still read it for deck
  elevation and the deck box shadow.
- **#5418's new meridiem branch.** The churn guard binds here:
  `useShiftHoldEventHints.ts` carries the 2026-11-27 sweep's own refactor
  (#5372, "drop the unreachable meridiem branch in the quick-time hint")
  inside the 30-day window, so the file is off limits absent a mechanical or
  correctness finding. The diff is purely additive, one guarded branch plus a
  test, and offers neither. `recentColumnTimeDigits()` is called twice in the
  new branch; that is taste, and not a reason to touch this file again.
- **#5419 and #5420 as diffs.** Both are themselves subtractions: #5419
  deleted `MIN_EVENT_HEIGHT_FOR_LOCATION_LABEL`, a prop and two render
  branches, and #5420 deleted two hand-rolled HTML email layouts and added a
  lint rule to stop a third. There is nothing left behind in either.

### A pattern in the sweep's own behavior

The 2026-11-23 entry told a human that the one-PR cap was being read as a
one-PR quota, and asked them to weigh an expected ship rate and a weekly
cadence. **Nothing changed, and the run since then is stronger evidence than
the entry that reported it.** 2026-11-24 found nothing, and then every sweep
from 2026-11-25 through 2026-12-02 shipped exactly one PR, eight consecutive
days at precisely the cap, never zero and never two. Over the 26 sweeps in
this ledger: 22 shipped exactly one, 4 shipped none, none shipped more.

Today is the first zero in nine days, and it is worth being plain about why it
happened. The window held six merges, which is a normal window for a daily
sweep, and two of the six were themselves cleanups. The nearest thing to a
finding was the `connections` unknown-vs-empty split, which has the exact
shape the sweep has shipped eight times running: a documented owning
definition, and other sites that do not consult it. A sweep meeting a quota
ships that one. It is still not debt, for the reason recorded above, and the
distance between those two readings is the whole risk the cap creates.

So the recommendation from 2026-11-23 stands and is now better supported: the
cadence is the lever, not the cap. The window between daily sweeps is one to
six merges on a small, already-reviewed repo, which is below the size where a
structural divergence can accumulate, and a sweep that finds its window empty
is under quiet pressure to promote the best near-miss in it. A weekly sweep
over a week of merges would put real candidates and the bar in the same run.
That remains a person's call; a sweep should not settle it by editing its own
skill.

## 2026-12-02

One finding, shipped as the demo-seed flag pin. Swept the three merges that
landed after the 2026-12-01 ledger: #5413, #5414 and #5415. #5412 was that
sweep's own output and is excluded, and everything through #5411 is closed by
the 2026-12-01 and earlier entries and was not re-opened. Gate step 1 was
clean on all three detectors: `bun knip` reports no unused files or exports
(the same three standing config hints), `bun lint` passes every rule, and
`bun type-check` passes. Deepened to 350 commits with `git fetch --deepen=300`
before trusting the churn guard, per the 2026-11-28 note.

- **The finding: the demo-week Playwright fixture pre-marked the first-run
  sample-event seed with a sentinel the migration runner does not accept.**
  `demo-week-fixture.util.ts:47` wrote
  `"compass.migration.demo-data-seed-v2": "done"`, but
  `runExternalMigrations` (`migrations.ts`) treats only the literal
  `"completed"` as done, in both the skip check and the value it writes back.
  So the flag was inert: the seed ran anyway, exactly as if the fixture had
  not set it.

  Reproduced before fixing, against the real runner with a mock store: with
  the flag at `"done"`, `migrate()` runs and `putEvents` is called, and the
  runner then overwrites the flag with `"completed"`; with the flag at
  `"completed"`, `putEvents` is never called. The symptom is the race #5414
  had just fixed one layer up. `prepareParityDemoWeek` waits only for
  `#timedColumns`, then calls `putLocalEventRecords(..., { replaceAll: true })`,
  which clears the object store and writes `demo-seed.json`. The background
  seed it meant to suppress can land after that clear, leaving
  `generateDemoData`'s "Morning standup", "Try Compass", "Exercise" and
  "Weekly sync" in the store alongside the fixture's 22 events, in the two
  specs that screenshot that grid (`up-next-banner-layout.spec.ts`,
  `up-next-hidden-during-onboarding.spec.ts`). `expectDemoGrid` cannot catch
  it: it waits on `/Try Compass|Morning standup/i`, and both titles exist in
  the generated seed, so a grid holding leaked sample events still satisfies
  it. Nondeterministic in the other direction too, since the leaked events
  decide whether `DemoEventsBannerGate` renders at all.

  This is the `WEEKS_PER_ROW` shape with the divergence already live rather
  than latent. Fixed by writing `"completed"`, and pinned mechanically rather
  than by refactor, following the 2026-12-01 landing-pricing precedent: the
  e2e tsconfig maps `@core/*` only and no e2e file imports `@web/*`, so a
  Playwright harness cannot import the constant. `e2e-migration-flags.test.ts`
  reads both harness files and compares their flag-key and sentinel literals
  to `DEMO_DATA_SEED_FLAG_KEY` and the newly named
  `EXTERNAL_MIGRATION_COMPLETED_FLAG`. Confirmed to fail in both drift
  directions: restoring `"done"` fails one assertion, and bumping the
  migration id to `demo-data-seed-v3` fails all four across both harnesses.
  The two literal `"completed"` assertions in `migrations.test.ts` were left
  alone on purpose: the sentinel is a persisted wire value that browsers
  already hold, so something should still pin the string itself, not only its
  agreement with a constant.

  Churn guard: no `refactor` commit has touched `demo-week-fixture.util.ts`
  (last: #5283, a chore) or `migrations.ts` (no commits in 30 days) in the
  window.

- **The landing auth redirect in `index.html`** (#5413). The new inline
  pre-paint script re-implements `normalizeStoredAuthState`'s legacy
  `isGoogleAuthenticated` migration and hardcodes `"compass.auth"`, and its
  own comment says it is matching the calendar. Examined closely because it is
  the same shape as the finding above, and kept: the two expressions are
  equivalent for every input, checked value by value
  (`typeof x === "boolean" ? x : false` against `x === true` agrees on `true`,
  `false`, and absent), so nothing has drifted. It is a non-module script in a
  static HTML file copied to the build verbatim and cannot import `@web/*`,
  and `e2e/auth/stale-session.spec.ts` now covers the `/` to `/week` redirect
  for a returning browser. Named here rather than closed: if the app's
  "has this browser ever signed in" rule changes, this is the first place a
  future sweep should look, and it is a candidate for the same
  literal-pinning treatment if it ever carries a second reader.

- **`loadAuthenticated`'s early return** (#5414, `loaders.ts`). Reads the
  owning `hasUserEverAuthenticated()` rather than its own copy of the storage
  rule, which is the correct side of the boundary. Its two new tests cover
  both branches. Nothing to do.

- **`ensureOfflineDataStoreReady` awaiting `initPromise`** (#5414). Awaiting a
  promise then re-checking readiness looks redundant, but the comment names
  the mechanism: the store reports ready when IndexedDB opens, before
  migrations finish, and `.catch(() => undefined)` deliberately lets a failed
  migration fall through to reading the open store. The registry test pins
  that it waits for the seed and not just the open. Load-bearing, not debt.

- **The `"compass.auth"` literal across the e2e harnesses.** Twelve or so
  specs and harness files write it directly. Same boundary as above, and the
  established convention for this layer; pinning all of them would be a fix
  much larger than the problem, and the key is stable (`STORAGE_KEYS.AUTH` is
  compile-time guarded to keep its `compass.` prefix).

- **#5415.** A `mongodb-memory-server` version bump across three
  `package.json` files and `bun.lock`. Not a lead.

## 2026-12-01

One finding, shipped as the landing pricing pin. Swept the 14 merges that
landed after the 2026-11-30 ledger: #5396, #5397, #5398, #5399, #5400, #5402,
#5403, #5404, #5405, #5407, #5408, #5409, #5410 and #5411. #5395 was that
sweep's own output and is excluded, and everything through #5394 is closed by
the 2026-11-23 through 2026-11-30 entries and was not re-opened. Gate step 1
was clean on the three named detectors: `bun knip` reports no unused files or
exports (the same three standing config hints), `bun lint` passes every rule,
and `bun type-check` passes. Deepened to 402 commits with
`git fetch --deepen=300` before trusting the churn guard, per the 2026-11-28
note.

- **The finding: the homepage quoted the price and trial length as literals,
  and nothing tied them to `BILLING_PLAN`.** #5411 put
  `$7.99 a month after a 7-day free trial. Cancel anytime.` into
  `gamebook.story.js:92`. Both numbers are owned elsewhere:
  `BILLING_PLAN.DISPLAY_PRICE` (`amount: 799`, `interval: "month"`) and
  `BILLING_PLAN.TRIAL_LENGTH_DAYS` (`7`) in
  `packages/core/src/constants/billing.constants.ts`. Every other user-facing
  site derives from them, including `CheckoutCelebrationModal.tsx:28`
  (`${BILLING_PLAN.TRIAL_LENGTH_DAYS}-day trial`),
  `trial-start-display.util.ts`, `PlanSection.tsx` and `TrialStartAsk.tsx`,
  and `stripe.service.ts:78` passes `TRIAL_LENGTH_DAYS` as Stripe's
  `trial_period_days`, so it is the trial the account actually gets. The
  landing copy was the only one holding its own numbers.

  Unguarded in both directions, and confirmed by construction: no test reads
  `gamebook.story.js` at all (`copy-static-assets.ts:73` only copies it) and
  `e2e/onboarding/homepage.spec.ts` makes no price or trial assertion.
  Reproduced before fixing: with `TRIAL_LENGTH_DAYS: 14` and
  `amount: 999`, Checkout grants 14 days, the celebration modal says
  "14-day trial" and Settings says "after 14 days", while the homepage still
  advertised `$7.99 a month after a 7-day free trial` and the suite stayed
  green. The price half is worse than a stale literal: the core comment says
  the amount lives in Stripe "so operators can change the price without a
  deploy", and `DISPLAY_PRICE` "must match the Stripe price id", so a priced
  surface that can never re-read the catalog misstates terms to every
  prospective customer. This is the `WEEKS_PER_ROW` shape.

  Closed mechanically rather than by refactor, following the 2026-11-10
  CryptoKit precedent. The story is a `window.GAMEBOOK_STORY` template
  literal in a non-module script copied to the build verbatim, and its own
  header calls it "the only file a copywriter needs to touch", so
  interpolating constants into it would need a new global and would take
  plain prose away from the people who edit it. Instead
  `landing-pricing-copy.test.ts` reads the numbers back out of the pricing
  line and compares them to the owning constants. Values, not the sentence:
  the copy can be reworded freely, and only the price, interval and trial
  length are pinned. Behavior identical, test-only, no product copy changed.
  All three assertions fail against drifted constants and pass against the
  real ones.

  Churn guard: no `refactor` commit has touched `gamebook.story.js` or
  `index.html` in 30 days. Their history is #5262, #5263, #5264, #5268,
  #5269, #5274, #5402, #5407, #5410 and #5411, all feat or fix.

- **The landing terminal surface** (`gamebook.js`, `gamebook.story.js`,
  `journey.js`, `crt.css`, `index.html`). Four PRs in three days (#5402,
  #5407, #5410, #5411) rewriting copy, choices, CRT styling and the story
  graph on a homepage that launched this week. That is product and visual
  iteration on a new surface, not structural debt, same judgment as the
  `reflection-life-image.ts` typography churn on 2026-11-09. The pricing pin
  above is the exception because it is a numeric divergence, not taste.

- **`weekViewDateString`** (#5405, `week-window.util.ts`). Looks like a new
  abstraction over a one-line `startOf("week")`, but it is the correct
  direction: it removed the inline copy in `LifeView.tsx` and gave
  `CommandPalette.tsx` the same rule, and it has to read `useViewStore` to
  keep the target day visible when the week view shows fewer than seven
  columns. Already the owning module; nothing left to fold.

- **`reflection-invite.util.ts`** (#5404). Replaced
  `WelcomeModal/pending-reflection-opt-in.ts` and its storage key outright
  rather than leaving a parallel copy; the old key and util are deleted, and
  `knip` confirms no orphan. Finished work, not a lead.

- **`reproject.ts`** (#5403). Moved the horizon decision out of
  `connection.routes.ts` into the domain module, net smaller at the call
  site. Consolidation, not duplication.

- **`billing-confirmation.ts` and `email-layout.ts`** (#5399). The
  cancellation and subscription bodies share the layout helper and differ
  only in the sentence each one owns. Folding the two remaining branches
  would couple copy that changes for different reasons.

- **`grid-pointer-target.ts`** (#5398) and **`useGridEventEditShortcuts.ts`**
  (#5400). Both widen an existing predicate by a few lines against real
  pointer and hidden-event cases. Load-bearing by the 2026-11-09
  `date-picker-keyboard-dom.util.ts` standard: touch only for a real defect.

- **Repo-wide.** `bun knip` reports no unused files or exports, `bun lint`
  passes every rule including the semantic-color, barrel and locator checks,
  and `bun type-check` passes.

## 2026-11-30

One finding, shipped as the shared earliest-birth-date bound in the Life
birth-date parser. Swept the five merges that landed after the 2026-11-29
ledger: #5390, #5391, #5392, #5393 and #5394. #5389 was that sweep's own
output and is excluded, and everything through #5388 is closed by the
2026-11-23 through 2026-11-29 entries and was not re-opened. Gate step 1 was
clean on the three named detectors: `bun knip` reports no unused files or
exports (the same three standing config hints), `bun lint` passes every rule
including the semantic-color, barrel and locator checks, and `bun type-check`
passes. Deepened to 387 commits with `git fetch --deepen=300` before trusting
the churn guard, per the 2026-11-28 note.

- **The finding: the earliest accepted birth date was four parallel `1900`
  literals, and the parser ignored its own `minDate`.**
  `parseLifeBirthDateInput` takes `minDate` as a parameter, but its year-only
  branch compared against a hardcoded `1900`
  (`parseLifeBirthDateInput.util.ts:66`) and both rejection messages named
  `1900` as a literal (`:69`, `:90`), while the two call sites each built the
  bound themselves: `LifeSidebarContent.tsx:67` as
  `new Date(1900, 0, 1)` and, new in #5391, `LifeBirthDatePrompt.tsx:20` as a
  second copy of the same expression. The test file held a fifth copy and only
  ever passed 1900, so nothing guarded the parameter. #5391 is what made this
  admissible: before it there was one caller, and the util's hardcoding read
  as an unused parameter rather than a divergence; with a second entry point
  the rule had to be kept in step by hand across four sites.

  The defect is observable and was reproduced before fixing. With
  `minDate = new Date(1950, 0, 1)`, the parser accepted a bare `"1900"` and
  `"1949"` as valid year jumps, and rejected `"1945-01-01"` with
  "Enter a date in 1900 or later", naming a bound that was not in force. So
  raising the bound at either call site would have left the year path on the
  old rule while the full-date path moved, and the copy would have explained
  the wrong year to the user: a validator desynced from the message beside it,
  silently. This is the `WEEKS_PER_ROW` shape.

  Fixed by making `parseLifeBirthDateInput.util.ts` the owning module:
  `LIFE_BIRTH_DATE_MIN_YEAR` and `LIFE_BIRTH_DATE_MIN` are exported there, the
  year branch and both messages derive from `options.minDate.getFullYear()`,
  and both call sites plus the test import the constant. Behavior identical:
  every caller passes 1900 today, so every message and every accepted value is
  character-for-character what it was. Pinned with a `honours the caller's
  minDate` block that passes a 1950 bound through all three paths, plus a test
  that the constant is January 1 of the minimum year; the three new
  assertions fail against the previous implementation.

  Churn guard: `parseLifeBirthDateInput.util.ts` carries only #5093, a fix,
  and `LifeBirthDatePrompt.tsx` is new in #5391. `LifeSidebarContent.tsx`
  carries #5041, a prior sweep refactor inside 30 days, so it is off limits
  for a rework; the change there is one line swapping a literal for the
  imported constant, which the guard admits as the mechanical consequence of a
  correctness defect in a clean file rather than a second pass over that file.

- **`RANDOM_BIRTH_MIN_AGE` / `RANDOM_BIRTH_MAX_AGE`** (#5391, `life-math.ts`).
  Off limits anyway: `life-math.ts` carries #5389, last sweep's own refactor.
  Examined and nothing admissible. `spanDays` uses `* 365`, so the roll tops
  out at age 59 rather than 60, which the new test pins deliberately
  (`life.utils.test.ts`). Leap days in a plausible-birth-date generator are
  not a defect, and the `random` lifespan entry next door already references
  the constant it owns.

- **The intro prompt's year convention** (#5391, `LifeBirthDatePrompt.tsx`).
  `readBirthDate` maps a bare year to January 1 while
  `lifeBirthDateGridAnchor` maps it to a grid cursor. Shared input, different
  intent, and the divergence is documented in the prompt's own comment: the
  prompt has no day picker to defer to, so it must resolve a year to a date.
  Not a copy. Noted as a residual: the prompt drops `usesMonthDayOrder`, so
  the sidebar field discloses "· month/day" on an ambiguous `3/4/1990` and the
  prompt silently picks month/day order. Closing that changes what the prompt
  shows the user, which is a product decision, not debt a sweep may settle.

- **`renderWelcomeEmail`'s inline-link substitution** (#5394,
  `email-layout.ts`). Looked hardest here, since the rewrite replaced a
  heading-and-button layout with `escapeHtml(p).replace(escapeHtml(label),
  link(...))` and a parallel raw-text `p.replace(label, ...)`. Left alone: the
  two branches cannot disagree, because `escapeHtml` is a character-wise map
  and so preserves substring matches, and `inline` gates both. Two residuals,
  both latent rather than live: `String.prototype.replace` interprets `$&` and
  `$\`` in the replacement, so a CTA href containing `$` would corrupt the
  link (no current href does), and a label appearing in two paragraphs would
  produce two links against the "one underlined link" the doc comment
  promises (no current content does). Both are smaller than the abstraction
  that would remove them, and worth folding into the next change to the
  module.

- **`heading` removal** (#5394). The rewrite dropped `heading` from
  `WelcomeEmailContentEntry` and from all nine content entries rather than
  leaving a field nothing rendered. Verified no reader remains; the surviving
  `heading` identifiers in `reflection-content.ts` and
  `email.reflection.controller.ts` are that module's own section headings, a
  different concept. This is the opposite of a finding.

- **`LIFE_PREFERENCES_REQUEST_TIMEOUT_MS`** (#5392, `user.api.ts`). Equal to
  the exported `USER_METADATA_REQUEST_TIMEOUT_MS` (30s) in the same file.
  Deliberately not folded: two independent request budgets that coincide
  today, and the metadata one is exported because its single-flight comment
  explains why it exists. Binding them would couple two timeouts that a slow
  endpoint would need to separate.

- **The `lifeThisWeekEligible` prop chain** (#5392). `useShortcutHintContext`
  stopped calling `useLifePreferences()` itself and now takes the flag as a
  parameter, threaded `LifeView` to `SidebarShell` to `SidebarStatusBar`.
  Checked that the chain is complete rather than dead: `LifeView.tsx:311`
  passes `isLifeThisWeekFocusEligible(preferences)`, so the hook is not
  stranded on its `= false` default. This removed a duplicate preferences
  load from the status bar, which is debt repaid, not debt added.

- **Alt+Arrow week-event scrolling** (#5391). The new binding is declared once
  in `APP_SHORTCUT_BINDINGS`, and `shortcuts.registry.ts`,
  `REGISTRY_RUNTIME_KEY_SOURCES` and the two `useAppShortcutUp` call sites in
  `LifeView.tsx` all derive from it. No hotkey string is restated anywhere.
  The model for how a new shortcut should land.

- **`confirmationSent` plumbing** (#5394). `setReflectionEnabled` returns it,
  the controller forwards it, the schema marks it optional, and the toast copy
  lives in one exported `REFLECTION_CONFIRMATION_SENT` consumed by both the
  toast and the Settings status line. The new read-before-insert in
  `enqueueReflectionConfirmation` does not open a race:
  `emailSendRepository.insertMany` uses `ordered: false` and swallows
  duplicate-key errors, so two concurrent opt-ins still queue one email.
  Nothing to do.

- **`hello@mail.compasscalendar.com` in the preview** (#5393,
  `ReflectionEmailPreview.tsx`). The sample email's "From" line states a
  sender address that really comes from `CONFIG.EMAIL_FROM`, which
  `reflection-confirmation.ts` parses for the "add this address" copy. Noted
  as a residual, not a finding: the real value is deploy configuration, not a
  repo constant the web can import, so closing it needs a new endpoint or
  build-time injection. That is a fix larger than the problem for an
  illustration. The 2026-11-28 entry on this file's fictional sample numbers
  still holds and was not re-opened.

- **The weekly-review description, three times over** (#5393). The settings
  control, the welcome-sequence step and the opt-in landing page each
  paraphrase "highlights from your week, memories from past years, a look
  ahead". Per-surface marketing copy, deliberately varied in length and voice.
  Not a shared definition.

- **`#5390`** (posthog-node). Lock and manifest only, no source touched. Not a
  sweep lead.

- **Sweep mechanics.** The bar held: five merges, one finding, and the finding
  was created by this window rather than inherited. Worth noting for the next
  sweep that the Life view has now taken 12 of the last 14 merges, and the
  2026-11-29 ledger already flagged add-then-delete churn in its sidebar
  cluster. That is the feature's own iteration, not the sweep's, and nothing
  in it was admissible this week, but a surface iterating that fast is where a
  real drifted copy is most likely to appear next.

## 2026-11-29

One finding, shipped as the hardcoded average lifespan in the life variation
table. This is the finding the 2026-11-28 ledger deferred by budget and handed
to this sweep explicitly. Swept the seven merges that landed after that ledger:
#5382, #5383, #5384, #5385, #5386, #5387 and #5388. #5381 was that sweep's own
output and is excluded, and everything through #5380 is closed by the
2026-11-23 through 2026-11-28 entries and was not re-opened. Gate step 1 was
clean on the three named detectors: `bun knip` reports no unused files or
exports (the same three standing config hints), `bun lint` passes every rule
including the semantic-color, barrel and locator checks, and `bun type-check`
passes. Deepened to 381 commits with `git fetch --deepen=300` before trusting
the churn guard, per the 2026-11-28 note.

- **The finding: `LIFE_VARIATIONS.average` hardcoded `79`.**
  `life-math.ts:2` defines `DEFAULT_LIFESPAN = 79` and `life-math.ts:17` then
  wrote `average: { defaultLifespan: 79 }` as a literal, while the sibling
  `random` entry correctly referenced `RANDOM_LIFESPAN_MAX`. The divergence is
  observable inside one file: `life-preferences.storage.ts:22` defaults the Zod
  schema from `DEFAULT_LIFESPAN` and `:34` defaults
  `DEFAULT_LIFE_PREFERENCES.lifespan` from
  `LIFE_VARIATIONS.average.defaultLifespan`, so raising the shared constant
  would have moved one and left the other on 79. The visible symptom is a
  three-way disagreement: a user with no stored preferences would get the old
  79, a stored row missing the `lifespan` key would parse to the new value, the
  reflection email caption built by `reflection-life-progress.ts:14` would read
  "N-year average" off the new constant, and the sidebar's "Average" button
  (`LifeView.tsx:236`, `life-search.ts:60`) would keep setting the old one. The
  grid rows in `reflection-life-image.ts:46` would move with the constant while
  the button did not, which is the `WEEKS_PER_ROW` shape: a grid desynced from
  its own caption, silently. No test guarded the pair. Replaced the literal with
  the constant and pinned the invariant in `life.utils.test.ts`, including
  `clampLifespan`'s own `DEFAULT_LIFESPAN` fallback, so re-hardcoding either
  side now fails. Behavior identical: the constant is 79 today. Churn guard
  clean: `life-math.ts` and `life-preferences.storage.ts` have one commit each
  in the last 30 days, #5083, a feat rather than a prior sweep refactor.

- **`long: { defaultLifespan: 100 }` stays a literal**, equal to
  `RANDOM_LIFESPAN_MAX` today. Deliberately not folded: the longest lifespan a
  user may pick and the ceiling the random roll draws from are two product
  decisions that happen to share a number. Binding them would be the
  "collapsing two things that change for different reasons" mistake, and the
  `random` entry already references the constant it genuinely owns.

- **`PAYING` in `billing-confirmation.ts`** (#5383). Looked hardest here, since
  a new 113-line email module defining `new Set(["trialing", "active",
  "past_due"])` is where a drifted copy would be, and
  `billing.constants.ts:41` does hold `WRITE_ACCESS_BY_STATUS` whose `true`
  entries are exactly those three statuses. Left alone: these are two concepts
  that coincide today, not one definition copied. `WRITE_ACCESS_BY_STATUS`
  answers an authorization question and has one consumer,
  `billing.service.ts:48` computing `isReadOnly`; `PAYING` answers which
  billing transition earns a confirmation email. A grace period that grants
  write access without payment is a plausible next requirement and would need
  them to diverge, so folding them would couple an email decision to an access
  decision. Noted as a residual rather than a finding: `PAYING` is a
  `Set<string>` with no type relationship to `BillingSubscriptionStatus`, so
  unlike the exhaustive `Record` next door it would not raise a type error if a
  status were added or renamed, and the failure would be a silently unsent
  confirmation. Typing it as `ReadonlySet<BillingSubscriptionStatus>` would
  close that mechanically without merging the concepts; too small to spend this
  sweep's budget on, and worth folding into the next change that touches the
  module.

- **The life week sidebar cluster** (#5382, #5384, #5385, #5386, #5388). Five
  PRs reworking `LifeSidebarContent.tsx`, `LifeWeekPreview.tsx` and
  `LifeWeekEvents.tsx` in roughly two days, with `LifeSidebarSplit.tsx` added
  by #5385 and deleted by #5386, and `LifeArchiveWeek.tsx` plus its route added
  by #5386 and deleted by #5388. Off limits by the churn guard regardless:
  `LifeWeekEvents.tsx` carries #5369 and `LifeSidebarContent.tsx` carries
  #5041, both prior sweep refactors inside 30 days, and the finding here would
  not be mechanical. Examined anyway and found nothing admissible. The one new
  file, `formatLifeWeekRange.ts`, is not a copy of the `Intl.DateTimeFormat` in
  `LifeWeekEvents.tsx:81`: that one is a timezone-aware per-day heading
  (`weekday`, `day`, `month`) and this one is a `formatRange` over a week's
  endpoints. Shared shape, different intent. This is product iteration on a
  surface still being designed, not structural debt, and the add-then-delete
  churn is the feature's own, not the sweep's.

- **#5387 and #5383 otherwise.** #5387 narrows which PostHog event a declined
  Google scope emits; a behavior fix with tests. #5383's billing confirmation
  module is new, documented, routes both the webhook and the direct API write
  through one transition check so neither double-sends, and already pins its own
  no-em-dash copy rule in `billing-confirmation.test.ts:60`. Nothing to do.

## 2026-11-28

One finding, shipped as the duplicated HTML encoder in the description
plain-text helper. Swept the nine merges that landed after the 2026-11-27
ledger: #5370, #5373, #5374, #5375, #5376, #5377, #5378, #5379 and #5380.
#5372 was that sweep's own output and is excluded, and everything through
#5371 is closed by the 2026-11-23 through 2026-11-27 entries and was not
re-opened. Gate step 1 was clean on the three named detectors: `bun knip`
reports no unused files or exports (the same three standing config hints),
`bun lint` passes every rule including the semantic-color, barrel and locator
checks, and `bun type-check` passes.

- **The finding: #5374 introduced a second copy of the repo's HTML encoder.**
  `packages/core/src/util/escape-html.util.ts` is the owning definition,
  documented as the encoder "for an HTML attribute or text node", and six
  sites import it (`render-meet-landing-html.ts`,
  `public-booking.service.ts`, `desktop-reminder.email.ts`,
  `reflection-content.ts`, `email-layout.ts` and the booking confirmation
  body). #5374's new `plain-text-description.ts` re-implemented it as a
  byte-identical private `escapeHtml`, so the repo had seven HTML-escaping
  sites and only six of them registered on the shared primitive. The two are
  equal today, which is exactly why nothing would notice them diverging: the
  divergence appears the next time someone hardens the core encoder (the
  obvious one being `'` for single-quoted attributes) and the
  description-to-HTML path silently keeps the weaker version. That path is
  not incidental, it is where user-typed description text is escaped and then
  interpolated into `<p>` and `<a href="...">` markup for the editor and the
  context menu, so a missed hardening there is XSS-shaped rather than
  cosmetic. No test guarded it either: the only escaping assertion at the
  site covered `<` and `>` via a script tag, and neither `&` nor `"` was
  pinned, so the copy could have drifted on those two characters without
  failing anything. Deleted the copy, imported the owning definition, and
  added one test pinning the full contract (`&`, `"` and `<` in a single
  input) so this site now fails if its encoder stops matching core's.
  Behavior identical; the swapped-in function is character-for-character what
  it replaced. Churn guard clean: `escape-html.util.ts` has no commits in the
  last 30 days and `plain-text-description.ts` only #5374 itself, which is a
  fix, not a prior sweep refactor.

- **Deferred by budget, still a real finding: `LIFE_VARIATIONS.average`
  hardcodes `DEFAULT_LIFESPAN`.** `life-math.ts:2` defines
  `DEFAULT_LIFESPAN = 79` and `life-math.ts:17` then writes
  `average: { defaultLifespan: 79 }` as a literal, while its sibling
  `random` correctly references `RANDOM_LIFESPAN_MAX`. The divergence is
  observable in one file: `life-preferences.storage.ts:22` defaults the Zod
  schema from `DEFAULT_LIFESPAN` and `:34` defaults the preferences object
  from `LIFE_VARIATIONS.average.defaultLifespan`, so raising the shared
  constant moves the schema default and the reflection email's
  "N-year average" caption while leaving the stored default and the sidebar's
  "Average" button on 79. This is the `WEEKS_PER_ROW` shape and it is
  admissible, but it is pre-existing (#5083, outside this sweep's window) and
  the one-PR budget went to the in-window finding above. Next sweep should
  take it; the fix is replacing the literal with the constant.

- **`ReflectionEmailPreview.tsx` restates the real email's sections**
  (#5375). The settings preview hardcodes the headings, the sample dates and
  "39% done (79-year average)" that `reflection-content.ts` and
  `reflection-life-progress.ts` generate for real. Left alone: every number in
  it is openly fictional ("Pottery class", "Jun 15-21"), nothing in it derives
  from a shared constant, so there is no internal pair that can desync the way
  the life PDF's grid and caption could. Driving the real generator in the
  browser to render a sample would add a backend dependency to a settings
  illustration, which is a fix larger than the problem.

- **The promotion-code cluster** (#5378, #5379, #5380). Looked hardest here,
  since three PRs reworked one area in two days and that is where a drifted
  copy would be. There is none: `BillingPromotionCodeSchema` in
  `packages/core/src/types/billing.types.ts` owns the trim, upper-case and
  `/^[A-Z0-9_-]{1,64}$/` rule, and both consumers parse through it, the web in
  `useAuthModal.ts:82` and the backend in
  `supertokens.middleware.util.ts:47`. The `checkout=1` search param and the
  overlay rename in #5379 are plain behavior changes with tests. Nothing to do.

- **The sync-horizon move** (#5377). Lifted `HORIZON_PAST_MONTHS` and
  `HORIZON_FUTURE_MONTHS` out of `@sync/domain/horizon` into
  `@core/constants/sync-horizon.constants` so the web could tell "no events"
  from "older than we keep", and both former consumers now import from core.
  This is the opposite of a finding: it removed the conditions for one. Noted
  that the web only checks the past edge, so a week past the future horizon
  still reads "No calendar events this week"; that is a product call about
  wording, not debt, and escalates rather than being swept.

- **`CommandPalette.tsx` holds three components** (`CommandPaletteContent`,
  `CommandPalette`, `LifeCommandPalette`), against the one-component-per-file
  rule. Left alone: `bun lint` mechanically enforces the rules it owns and
  passes here, the file predates this window, and splitting it is the
  consistency rename the skill rules out absent a correctness problem. #5380's
  own change to it was a clean extraction in the right direction, moving the
  discount row into `useDiscountCodeCmdItems.ts`.

- **Dependency bumps** (#5370 jsdom 31, #5373 qs). Lock and manifest only, no
  source touched. Not sweep leads.

- **Sweep mechanics: the churn guard misfires on a shallow clone.** The
  command in the skill, `git log --since="30 days ago" --oneline -- <path> |
  grep -i refactor`, matched for every path in the repo on first run. The
  scheduled checkout is shallow (50 commits, `.git/shallow` present) and its
  grafted root commit carries all 3,357 files with the subject
  `refactor(web): drop the dead all-day rowCount from the event view model
  (#5330)`, so the guard reported a prior sweep refactor on files that commit
  never modified. Ran `git fetch --deepen=300` to get 373 commits of real
  history before trusting the guard. Future sweeps must deepen first; taken at
  face value the guard would have declared the whole repo off limits.

## 2026-11-27

One finding, shipped as the dead meridiem branch in the quick-time indicator.
Swept the four merges that landed after the 2026-11-26 ledger: #5365, #5366,
#5367 and #5371. #5369 was that sweep's own output and is excluded, and
everything from #5341 through #5364 is closed by the 2026-11-23 through
2026-11-26 entries and was not re-opened. Gate step 1 was clean on the three
named detectors: `bun knip` reports no unused files or exports (the same three
standing config hints), `bun lint` passes every rule including the
semantic-color, barrel and locator checks, and `bun type-check` passes. The
churn guard did not bind: no prior sweep refactor has touched
`QuickTimeIndicator.tsx`, `quick-time.util.ts` or `useShiftHoldEventHints.ts`
in the last 30 days.

- **The finding: `quickTimeHintParts` guarded a buffer state that cannot
  exist.** #5371 taught the typed-time shortcut to close a sequence with `a` or
  `p`, and added `/[ap]$/.test(digits) ? digits : digits.padEnd(4, "_")` to the
  indicator so a meridiem-suffixed buffer would echo unpadded. That branch is
  unreachable. The only write that puts a letter in the buffer is the meridiem
  keypath in `useShiftHoldEventHints.ts`, which called
  `setQuickTimeDigits(digits + letter)` and then `commitQuickTime()`
  synchronously in the same keydown; `commitQuickTime` reads the buffer back,
  calls `resetQuickTime()`, and the store is `""` again before React's
  `useSyncExternalStore` subscription is flushed. Probed it by collecting every
  value the store held and every value React rendered while driving `2` then
  `a`: the store held `["", "2", "2a", "", "", ""]`, React rendered
  `["", "", "2", ""]`, and the event was created at 02:00. So the letter was
  written to global state purely to be read back one line later, and the
  indicator carried a ternary for a frame that never renders. Closed both ends:
  `commitQuickTime` now takes the closed sequence as an argument, so the
  meridiem key commits without the transient store write, and the indicator is
  back to one unconditional `padEnd`. Behavior identical.

- **Residual: #5371 shipped the keypath with no test on it.** The PR tested
  `resolveQuickTimeStart` (the pure resolver) for `2a`, `215p`, `12a`, `12p`,
  `1230p` and `13p`, but nothing covered the hook branch that feeds it, which
  is why the dead indicator branch went unnoticed. Added three tests for the
  keypath (`a` on a one-digit buffer commits at 02:00, `p` on a three-digit
  buffer commits at 14:15, a meridiem key with an empty buffer stays
  unclaimed) plus one pinning the invariant that keeps the indicator branch
  dead: no value React renders may contain `a` or `p`. Verified all four are
  load-bearing by mutation: disabling the meridiem branch fails three of them,
  and deferring the commit so the buffer holds the letter across a frame fails
  four, the invariant test among them.

- **`isMeridiemKey` vs `TYPED_TIME`** (`quick-time.util.ts`). The predicate
  `key === "a" || key === "p"` and the pattern `/^\d{1,4}[ap]?$/` spell the
  same letter pair twice in the owning module. Left alone: one answers "is this
  keystroke a meridiem key", the other validates a whole typed sequence, and
  they are four lines apart in the file that owns the rule. Folding them would
  mean deriving a character class from a predicate, which is more indirection
  than the duplication costs.

- **The `[ap]` capture in `USER_TIME_PATTERN`**
  (`web.date.util.ts:93`). Third spelling of the pair, and the one that looks
  most like a drifted copy, but it is not ours to converge: that pattern parses
  what a user types into the event form's time field, including `2:30pm` and
  `2.30 p.m.`, so its grammar is deliberately wider than the shortcut's. The
  shortcut delegates to `parseUserTime` for the actual parse, so there is one
  parser, not two.

- **The column-time-burst commits** (`useShiftHoldEventHints.ts:654`, `:700`).
  Both still write the buffer with `setQuickTimeDigits(...)` and then call
  `commitQuickTime()`, the same write-then-read-back shape the meridiem path
  had, and both were left as they are. The shape is only a defect when what it
  writes is unrenderable: these write digits, which `quickTimeHintParts` pads
  correctly, so no indicator branch depends on the transient value and nothing
  can diverge. Converting them would be taste, and they predate this window.
  `commitQuickTime`'s new parameter is optional precisely so they did not have
  to change. Checked that all six call sites invoke it directly, so none can
  pass a stray argument the way a bare function reference would.

- **Dependency bumps** (#5365 tiptap, #5366 react-query, #5367 tailwind). Pure
  `bun.lock` and `package.json` changes, no source touched. Not sweep leads.

## 2026-11-26

One finding, shipped as the life week preview's hidden-event check. Swept the
five merges that landed after the 2026-11-25 ledger (#5359, #5360, #5361,
#5362, #5364); #5358 was that sweep's own output and is excluded, and #5341
through #5357 are closed by the 2026-11-24 and 2026-11-25 entries and were not
re-opened. Gate step 1 was clean on the three named detectors: `bun knip`
reports no unused files or exports (the three standing config hints), `bun
lint` passes every rule including the semantic-color, barrel and locator
checks, and `bun type-check` passes. The churn guard did not bind: no prior
sweep refactor has touched the Life view or the sync writer adapter in the last
30 days (#5313 shows up under every path only because it is this clone's
grafted root commit, 3,354 files of initial import, not a sweep touch).

- **The finding: `LifeWeekEvents` re-implemented `isEventIdHidden` as a
  literal.** `apps/calendar-web/src/events/hidden/hidden-event-id.ts` owns the
  "is this event hidden" rule, `isEventIdHidden(eventId, hiddenEventIds)`, with
  its own test file pinning the null-safe semantics. Seven sites import it:
  `assign.row.ts`, `grid-event-card-chrome.ts`, `timed-deck.layout.ts`,
  `AllDayEvents.tsx`, `MainGridEvents.tsx`, `dayAllDayRows.util.ts` and
  `filter-events-visible-on-grid.ts`. `LifeWeekEvents.tsx`, new in #5364, was
  the one site that spelled the rule out instead:
  `!(event._id && hidden.has(event._id))`. The two agree today, so this is the
  weak end of the drifted-copy class, and it is admissible on the
  discoverability mechanism rather than on a present disagreement: the next
  change to hidden-event handling will be found by grepping the owning helper,
  and the life week preview would not be in the results. That subsystem is
  live, not frozen; #5352's era added a mutation coordinator with pending
  intents that `useHiddenEventIds` now merges into the query. Confirmed no test
  covered hidden filtering in the preview: neither `LifeView.test.tsx` nor
  `e2e/life/week-preview.spec.ts` mentions hidden events, so a divergence was
  silent in both directions. Fixed with one import and one expression, behavior
  identical, plus `LifeWeekEvents.test.tsx` pinning that a hidden event stays
  out of the preview. Verified the test is load-bearing by dropping the hidden
  term and watching it fail.

- **The `"cancelled"` literal in the Google writer** (#5359). The 409 branch
  now reads the tombstone back and patches it to `confirmed`, comparing
  `existing.status !== "cancelled"`, and `google-event.normalizer.ts` compares
  the same literal. Two sites, one string, which is the shape a drifted copy
  takes, but there is nothing of ours to drift from: that value is Google's own
  wire enum, read inside the Google adapter where provider knowledge belongs.
  Minting a local constant for a third party's documented enum adds an
  indirection without removing a divergence.

- **Reflection opt-in** (#5360). Three email PRs in a row on this path, and
  this one is consolidation rather than churn: the CLI's hand-rolled
  `updateOne` with its own `optedInAt` / `reflectionDisabledAt` / `$unset`
  bookkeeping is gone, and `packages/scripts/src/commands/reflection.ts` now
  calls `reflectionEnableBlock` and `setReflectionEnabled` like the two
  controllers do. #5360 deleted a drifted copy; it did not add one.

- **The Mongo prefilter beside `hasReflectionOptIn`.** `enqueueDueReflections`
  repeats the new rule as a query (`"reflectionPreferences.enabled": true`
  plus `"reflectionPreferences.optedInAt": { $type: "date" }`) while
  `hasReflectionOptIn` states it in memory. Keep both. The query is a
  prefilter an index can serve, and the loop re-checks each candidate with
  `if (!reflectionEligible(user)) continue;`, which calls the owning
  predicate. The authoritative gate is single; a drift in the query can only
  narrow the candidate set, never send a reflection to someone who has not
  opted in.

- **The three-level zoom ladder** (#5364). "There are three zoom levels, max
  index 2" is encoded at six sites: `boundedInteger(search.zoom, 2)` in
  `life-search.ts`, `Math.min(2, Math.max(0, zoom + step))`, the two
  `disabled={zoom === 0 | 2}` guards, `[100, 200, 300][zoom]` and
  `columnWidth` in `LifeGrid.tsx`, and the `["max-w-2", ...]` /
  `["h-2.5", ...]` triples in `LifeGridRow.tsx`. All six agree, so nothing is
  diverged; the cost is only that a fourth level would mean editing six
  places. Deriving the bound from the class arrays would couple a URL
  validator to Tailwind class lists, which is a worse trade than the repeat.
  Taste, not a finding.

- **`font-[VT323,monospace]` on the Life intro heading** (#5364). An arbitrary
  Tailwind value rather than a canonical utility, which `bun lint` does not
  police (its rule covers semantic colors). It is the established convention,
  not a new deviation: eleven calendar-web sites spell the family out the same
  way, plus the booking app, and `index.css` defines no display-font token for
  them to use. Introducing one is a repo-wide change to pre-existing code,
  outside this window and outside a sweep's one-PR budget. Worth a person's
  decision, not a sweep's.

- **`LifeWeekEvents` composing its own read instead of `useWeekEventViewModel`.**
  It calls `useWeekEventsQuery` and `useCalendarEventViewModel` directly, which
  is the first two thirds of that composed hook. Deliberate and correct: the
  third part is `assignEventsToRow`, which re-packs hidden all-day events into
  shared strip lanes, and a plain `<ul>` of titles has no lanes to pack.
  Checked the thing that would actually be a bug: calendar visibility is still
  applied, because `useCalendarEventViewModel` runs
  `filterEventsByVisibleCalendars`, so an unchecked calendar's events stay out
  of the preview.

- **`events.slice(0, 3)` in the preview** (#5364). Same judgment as the
  `reflection-content.ts` section caps on 2026-11-09: a display cap in the
  component that displays, with no second site deriving from it.

- **#5361 and #5362.** `knip` and `dompurify` version bumps touching
  `bun.lock` and `package.json` version strings only. No domain code for the
  three classes to apply to.

## 2026-11-25

One finding, shipped as the removal of the backend's runtime alias
registration. One merge landed after the 2026-11-24 ledger, #5357, which moved
the root `module-alias` range from `^2.2.2` to `^2.3.5`; #5355 was that sweep's
own output and is excluded, and #5341 through #5354 are closed by the
2026-11-24 entry and were not re-opened. Gate step 1 was clean on the three
named detectors: `bun knip` reports no unused files or exports (the three
standing config hints), `bun lint` passes every rule including the
semantic-color, barrel and locator checks, and `bun type-check` passes. The
churn guard did not bind: no prior sweep refactor has touched `package.json`
or `packages/backend/src/init.ts` in the last 30 days.

- **The finding: `module-alias` had no reachable consumer.** The dependency
  bump is what exposed it. `packages/backend/src/init.ts` guarded a
  `require("module-alias").addAliases({ "@backend", "@core" })` call behind
  `typeof Bun === "undefined" && __dirname.includes("/build/")`, and that
  condition can never hold. `build.backend.ts` bundles with `target: "bun"`
  and inlines everything, so Bun.build freezes `__dirname` in the artifact to
  the **source** directory (`packages/backend/src`), not the build directory,
  making the second conjunct false in the only place the branch was written
  for; under `bun --watch src/app.ts` and `bun test` the first conjunct is
  false. Three further independent reasons it could not have worked: the
  generated `build/backend/package.json` lists only `@resvg/resvg-js`, so
  `require("module-alias")` in the artifact would throw MODULE_NOT_FOUND; the
  bundle contains zero bare `@core/` or `@backend/` requires for an alias to
  resolve, verified by grep on a fresh `bun run build:backend`; and the two
  `import` statements below the block are hoisted and evaluated before it
  runs, so even under Node the registration would land after the imports it
  was meant to serve. Removing it also drops the unread `_moduleAliases` block
  in the root `package.json`, which only `module-alias`'s `init()` ever reads,
  and nothing imports `module-alias/register` or calls `init()`. What this
  prevents: a false signal that the backend artifact registers runtime
  aliases, wired so it would crash if it ever fired, plus a recurring cost on
  a runtime dependency with no consumer. #5357 is that cost, and it was this
  window's only merge.

- **`engines.node: ">=24.0.0"`** stays. It constrains what a contributor's
  local toolchain must provide, and is not evidence of a Node runtime for the
  bundle: every shipped entrypoint is Bun (`CMD ["bun", "app.js"]` in
  `self-host/Dockerfile.backend` and `Dockerfile.sync`, which
  `publish-docker-images.yml` builds and `compose.yaml` runs by image), and
  the bundle cannot run under Node at all. Confirmed by trying: `node app.js`
  on a fresh build dies at `__require is not a function` long before it
  reaches `init.ts`.

- **`"main": "build/src/app.js"` in `packages/backend/package.json`** is a
  stale path; the build writes `build/backend/app.js`. Left alone. Nothing
  reads it: no TypeScript file imports the bare `@compass/backend` or
  `@compass/core` specifier, all cross-package imports go through the
  `@core/*`-style `tsconfig.json` paths, and `@compass/core` already carries
  `"main": ""`. The root `dependencies` entries for the two `@compass/*`
  packages exist to create the workspace symlinks, which bun does from
  `workspaces` regardless. Correcting or emptying the field is a packaging
  decision with no current caller to validate it against, so it is a fix
  looking for a problem rather than a finding.

- **Pre-existing backend failures.** `bun test:backend:fast` reports 13
  failures in `GET /api/config` and the SSE server suite, on this branch and
  identically on an unmodified `origin/main` tree. Environmental, unrelated to
  the diff, and not this sweep's to fix.

## 2026-11-24

No finding. Swept the 14 merges that landed after the 2026-11-23 ledger
(#5341 through #5354); #5340 was that sweep's own output and is excluded.
Gate step 1 was clean on the three named detectors: `bun knip` reports no
unused files or exports (the three standing config hints), `bun lint` passes
every rule including the semantic-color, barrel and locator checks, and
`bun type-check` passes. No file in the window overlaps a prior sweep's
refactor (#5313, #5330, #5338), so the churn guard did not bind. Everything
below was examined and kept.

- **The reflection opt-in consolidation** (`reflection-opt-in.ts`, #5352).
  Three email PRs landed on this path in one window, which is the shape churn
  takes, but it is the opposite: #5352 created one owner for the rule, and
  both callers delegate to it. `reflection-preferences.controller.ts` and the
  new `email.reflection.controller.ts` share `reflectionEnableBlock` and
  `setReflectionEnabled` rather than each gating opt-in themselves, and the
  block reasons are user-facing copy owned in that one file. The web side does
  not copy the rule either: `ReflectionPreferencesControl` renders the
  backend's 403 `message` verbatim and only falls back to generic copy when
  the status is not 403. There is no second site to drift.

- **`UP_NEXT_IMMINENT_MINUTES`** (#5353). The feature PR itself removed the
  drifted copy: `UpNextBanner` held a local `MINUTES_BEFORE_START = 2` beside
  `useUpNextEvent`'s own threshold, and #5353 exported one constant and
  imported it. Checked for a third copy, since the hook's comment says it is
  shared with the upcoming-event notifier: there is none.
  `upcoming-notifier.logic.ts` works from per-event `popupReminderMinutes` and
  `MAX_NOTIFICATION_LOOKAHEAD_MINUTES`, a different rule with a different
  owner. Nothing left to fold.

- **`_dayNumber` in `assign.row.ts`** (#5342). The New Year lane bug was a
  real divergence, so the obvious question is whether another site still
  packs spans by day of year. Repo-wide, none does: the only surviving
  `dayOfYear()` call is `reflection-content.ts`'s `Your weekly review (N)`
  subject number, which is a label and not span arithmetic. No shared
  absolute-day helper exists for the new module-private `_dayNumber` to
  duplicate, and introducing one to serve a single caller would be a fix
  larger than the problem.

- **`SYNC_TOKEN_UNSUPPORTED_FULL_SNAPSHOT_INTERVAL_MS` vs the tail of
  `CURSOR_EXPIRY_HOLD_OFF_MS`** (#5349). Both are `6 * 60 * 60_000`, in
  `sync-token-unsupported.ts` and `sync-job-dispatch.service.ts`, and the
  first's comment says it "matches the widest cursor-expiry hold-off", which
  reads like a drifted copy waiting to happen. It should stay two constants.
  They are independent policies that merely coincide today: the ladder bounds
  provider quota for incremental pulls, the interval bounds the cost of
  authoritative full snapshots. Deriving one from the other would make a
  quota tweak to the ladder's tail silently change snapshot cadence, which is
  worse than the comment going stale. The comment recording the coincidence
  and its reason is the right treatment.

- **#5350's trial teardown.** A 285-line runbook, `reflection-initialization.ts`,
  `initializeReflectionPreferences`, and five config keys were deleted at
  once, which is where dangling references normally survive because `knip`
  cannot see docs or YAML. None did: no reference remains to
  `weekly-reflection-trial`, the removed module or endpoint, or
  `rolloutEnabled`, `rolloutStartDate`, `enrollExisting`, `trialUserId` and
  `trialEmail`. `compass.example.yaml` carries no `reflection` block at all
  and the schema's `reflection` stays `.optional()` with `enabled` defaulting
  to true, so a fresh `cp compass.example.yaml compass.yaml` still parses
  under `.strict()`.

- **The two focus hooks** (`useIsAnyCalendarEventFocused.ts`, #5346).
  `useIsAllDayEventFocused` was added beside the existing hook over a shared
  `useFocusCheck`, so each consumer subscribes its own `focusin`/`focusout`
  pair where one derived value would do. That is an efficiency preference, not
  one of the three classes, and the checks are module-level stable references
  so the `[check]` dependency causes no re-subscribe churn.

- **Booking status copy** (#5349). `PUBLIC_BOOKING_UNBOOKABLE` was reworded
  and a retry affordance added, but the copy constants stay owned by
  `public-booking.view.ts` and the retry is carried as a discriminated
  `retry: "page" | "slots"` field that the component resolves against its own
  queries. No copy was duplicated into the component.

- **#5341, #5343, #5344, #5345, #5348, #5347, #5354.** A Zustand hover field
  on the existing page-jump store; a pure JSX block move in `DatePicker.tsx`
  (26 insertions, 26 deletions, the identical `withTodayButton` block
  relocated); two CSS lines; a types-only dependency bump; one new grid
  constant with a comment deriving its value; a `firstVisibleDay` argument
  threaded into one hint helper; and one Tailwind variant
  (`not-peer-checked:hover:`). Nothing for the three classes to apply to.

### A pattern in the sweep's own behavior

This is the **second consecutive sweep with no finding**, which is worth
recording because it is the first direct evidence for what the 2026-11-23
entry argued. That entry observed a 93% ship rate always at exactly the
one-PR cap, and suspected the cap was being read as a quota rather than a
ceiling. Two null results in a row, on a 14-merge window that is much larger
than the 2-merge window of the previous run, is consistent with that reading:
when the sweep is not reaching for something, it finds nothing, even with a
week's worth of feature work to look at.

The two suggestions in that entry are still open and still need a person:
state an expected ship rate rather than only a per-run cap, and move the
sweep from daily to weekly. Nothing in this run changes that recommendation,
and a sweep should not settle it by editing its own skill.

## 2026-11-23

No finding. Two merges landed after the 2026-11-22 ledger, #5334 (supertest
7.3.2) and #5339 (tslib 2.9.1); #5338 was that sweep's own output and is
excluded. Both candidates are dependency version bumps touching only
`bun.lock` and a `version` string in `package.json`, with no domain code in
either diff, so there is nothing for the three admissible classes to apply
to. Gate step 1 was clean on the three named detectors: `bun knip` reports no
unused files or exports (the three standing config hints), `bun lint` passes
every rule including the semantic-color, barrel and locator checks, and
`bun type-check` passes.

- **The date-picker cluster is no longer churning.** The standing churn
  example in `SKILL.md` has gone quiet: in the last 30 days the picker,
  keycap, shortcut and hint files took three touches total (#5291, #5278,
  #5338), and the one refactor among them removed a workaround whose
  condition had provably expired rather than reworking a shared helper
  again. The churn guard is doing its job; no action.

### A pattern in the sweep's own behavior

`SKILL.md` asks the sweep to report patterns in its own behavior, so: **the
one-PR cap is being treated as a one-PR quota.** Of the 15 sweeps recorded
since the skill landed on 2026-11-09, 14 shipped exactly one PR and one
shipped none. The skill says "the expected result of a sweep is no PR" and
"a week that yields none is also a normal week", but the ledger shows a
93% ship rate, always at exactly the cap, never above it.

Each individual finding looks defensible, and they do map onto the three
admissible classes, which is exactly what makes this hard to see from inside
a single run: the failure mode the skill was written to stop was five
refactors of one file in a week, and that specific failure is fixed. What
replaced it is subtler. A daily sweep over a small, recently reviewed repo
that lands a refactor on 14 of 15 days is not finding a real divergence 14
days running; it is meeting a daily quota, on code the previous sweep just
reviewed and approved. The cap reads as a target because it is the only
number in the skill.

This is for a human to weigh, not for a sweep to settle by editing its own
skill. Two things a person might consider: stating an expected ship rate
rather than only a per-run cap, and running the sweep weekly rather than
daily, since the window between daily sweeps is now one or two merges, which
is below the size where a real structural divergence can accumulate.

## 2026-11-22

Swept the merges that landed after the 2026-11-21 ledger (#5278, #5305, #5331,
#5332, #5333, #5335, #5336, #5337); #5330 was that sweep's own output and is
excluded. Gate step 1 was clean on the three named detectors: `bun knip`
reports no unused files or exports (the three standing config hints),
`bun lint` passes every rule, `bun type-check` passes. One finding, shipped as
the removal of `monthPickerLocale`: #5279 extracted that cloned-locale
workaround on 2026-11-17 for react-datepicker 4.x, whose `Day` did not receive
`calendarStartDay`, and #5305 upgraded to 9.x four days later, where `Week`
spreads `calendarStartDay` into `Day` and `getStartOfWeek` passes it to
date-fns as `weekStartsOn`, which outranks `locale.options.weekStartsOn`. The
condition expired, and #5305 replaced the comment that recorded it with a
one-liner, so the clone read as deliberate design while the week start was
really governed by the prop beside it. Everything below was examined and kept.

- **The keycap consolidation** (`ShortcutKeycap.tsx`, #5278). A new file plus a
  deleted `ShortcutLabel` looks like a move that left two owners, but it is one:
  every keycap call site now renders `ShortcutKeycap`, and `isMacForwardDelete`
  and `getSpokenShortcutKey` are owned once in `shortcut.util.ts`. Dropping
  `variant="keycap"` at the `ShortcutKeys` call site is not a visual change
  either; `ShortcutHint` already defaults that variant.

- **Two key-token normalizers** (`ShortcutKeys.normalizeKeyToken`,
  `ShortcutTipParts.KeycapGroup`, #5278). The first resolves user-written
  aliases (`esc`, `cmd`) and uppercases lone letters; the second only
  uppercases, because tip keys come from `shortcut-tips.data.ts` in canonical
  form and never pass through an author's spelling. Folding them would put
  alias resolution on a path that has no aliases to resolve.

- **The paste-placement rework** (#5332). Replacing the grid-draft paste preview
  with `event-paste-preview.store` left no residue: the `pastePlace` draft
  activity and `event-paste-preview.lifecycle` are gone repo-wide, net -235
  lines, and `knip` finds nothing orphaned.

- **`GRID_POPPER_MODIFIERS` and the `react-datepicker-popper` selectors**
  (#5305). The constant and the DOM queries still say "popper" after the move
  to `@floating-ui/react`, but `react-datepicker` 9 still emits that class name,
  so the selectors are correct and the constant names the thing it configures.
  Renaming for consistency is not a finding. `@popperjs/core` and
  `@types/react-datepicker` were both removed from `package.json` in the same
  PR, so no dead dependency survived the migration.

- **`captureBootShell` as module state** (#5333). A module-level handle to
  `#boot-shell` plus a `cloneNode` looks like a global, but the node it captures
  is destroyed by the first React render, so the capture has to happen before
  mount and cannot live in a component. One writer, one reader.

- **`useResetLoadingOnPageRestore` called from two strategies** (#5333). The
  redirect and Google strategies each own their own `loading` state, so the hook
  is shared code over two independent states, not a copy.

- **`c-not-found`** (#5335). The 404 redesign stopped using the utility, but
  `SomethingBrokeView` still does, so it is not dead CSS.

- **The context-menu `details` array** (#5337). A three-entry literal with a
  `flatMap` that drops empty fields. Clunky-looking, but it is the only site
  that decides which event fields the menu shows, and the time label still comes
  from the shared `getGridCardTimesLabel`.

- **#5331 (toast progress gradient), #5336 (agent shipping and release
  ownership).** A scoped CSS override and CI workflow plus docs config. Per the
  2026-11-09 precedent, workflow config is not domain duplication.

## 2026-11-21

Swept the merges that landed after the 2026-11-20 ledger (#5322, #5323, #5325,
#5326, #5327, #5328, #5329); #5324 was that sweep's own output and is excluded.
Gate step 1 was clean on the three named detectors: `bun knip` reports no
unused files or exports (the three standing config hints), `bun lint` passes
every rule, `bun type-check` passes. One finding, shipped as the removal of the
dead `rowCount` field on `CalendarEventViewModel`. Everything below was
examined and kept.

- **The two hidden-strip packers** (`assign.row.ts`, `dayAllDayRows.util.ts`,
  #5322). Both assign `hiddenStripIndex` to same-day hidden all-day events, so
  one rule now looks implemented twice. It is not one rule: the week packer
  must find a lane free across an event's whole day span via
  `findRowForEvent`, while the day packer knows every chip in a column covers
  the same day and stacks in encounter order below that column's visible
  count. Folding them would recouple the day view to week day-span packing,
  which is what the file's own comment says it deliberately avoids.

- **Re-packing `allDayEvents` twice** (`useWeekEventsQuery.ts`, #5322). The
  pipeline packs without hidden ids, then `useWeekEventViewModel` packs again
  with them. The second pass is the fix, not leftover work: the hidden-event
  set lives in its own query and must not key the shared pipeline memo, which
  many consumers hit. The `hiddenEventIds.size === 0` guard keeps the common
  case at one pass.

- **The strip offset formula** (`GridAllDayEvent.tsx`, #5322).
  `hiddenStripIndex * (HIDDEN_EVENT_STRIP_WIDTH + HIDDEN_EVENT_STRIP_GAP)` is
  spelled at exactly one site, and both constants are owned by
  `grid.constants.ts`. Nothing to converge.

- **Regex HTML rewriting in `compactListItemHtml`** (#5329). Three chained
  regexes over `<li>` markup is the shape that usually wants a DOM parse, but
  the function runs on every editor keystroke through `onUpdate`, the comment
  states the provider behavior it repairs, and the three cases are pinned by
  tests. A `DOMParser` rewrite would be slower on the hot path and risks
  changing what TipTap round-trips. Touch only for a real formatting defect.

- **Code 290 overlapping its message pattern**
  (`mongo-network-error.util.ts`, #5323). The numeric code, the
  `TransientTransactionError` label, and the
  `transactionLifetimeLimitSeconds` message regex all match the same Atlas
  failure, which reads like three detectors for one condition. All three are
  load-bearing: the job wrapper sometimes flattens a cause into its own
  message string, where no `code` or `errorLabels` survive, and the second
  assertion in the new test pins exactly that case.

- **`LIFE_QUOTES` as a flat literal array** (#5328). A one-line data append to
  a 70-entry `as const` list. Data, not structure.

- **#5325, #5316 (README prose), #5327 (snappy bump), #5326 (autofix merge
  guard and watchdog).** Docs, a dependency version, and CI workflow config.
  Per the 2026-11-09 precedent on the macOS CI queue, workflow config is not
  domain duplication.

## 2026-11-20

Swept the merges that landed after the 2026-11-19 ledger (#5306, #5311, #5314,
#5315, #5316, #5321); #5313 was that sweep's own output and is excluded. Gate
step 1 was clean on the three named detectors: `bun knip` reports no unused
files or exports (the three standing config hints), `bun lint` passes every
rule, `bun type-check` passes. One finding, shipped as the single
`isEmailSequenceStopped` rule the reflection gate now consults. Everything
below was examined and kept.

- **`distinctTitles` applied twice to memories** (`reflection-content.ts`,
  #5321). `selectReflectionEvents` dedupes titles and slices to 3, then
  `highlights(input.memories)` dedupes again. The second pass is a no-op on
  the selector's output, but `highlights` is the renderer's own guarantee
  across all four sections and must not depend on which caller fed it.
  Removing it would couple the renderer to the selector's cap.

- **`chooseForDay`'s recursive reassignment** (`reflection-content.ts`,
  #5321). A backtracking search with a shared `tried` set, inside a closure,
  to spread highlights across days when one title is another day's only
  option. Intricate, but the comment states the bound (at most three selected
  days participate) and the window is bounded by `limit`. Taste, and the new
  tests cover the sparse-week and reassignment cases.

- **`Math.min(4, rows.length)`** in `dispatchReflectionBatch`
  (`reflection-dispatch.ts`, #5321). A bare concurrency literal in a file
  whose neighbours are named in `email.constants.ts`. Naming it is a rename
  with no correctness or discoverability gain; the provider spacing that
  actually matters already goes through `EMAIL_SEND_PROVIDER_SPACING_MS`.

- **The weighted page budget** in `readReflectionPage`
  (`reflection-read.service.ts`, #5321). The `floor(PAGE_SIZE / seriesWork) + 1`
  / `PAGE_SIZE + 1` limits plus a greedy weighted prefix read like an
  off-by-one waiting to happen. Checked: `windows` is capped at 8 by
  `ReflectionReadRequestSchema`, so `seriesWork <= 8 < PAGE_SIZE`, and the
  first row can therefore never exceed the budget and strand the page with an
  empty `rows` and a null `nextCursor`. Correct as written; the cap is what
  makes it correct, so leave both alone together.

- **`"daily"` cadence after the weekly-only switch** (#5321). Enrollment now
  always mints `"weekly"` and `dispatchReflection` cancels any non-weekly
  edition, which makes the `cadence === "daily"` branches in
  `reflection-schedule.ts` and `reflection-content.ts` look unreachable. They
  are not: `welcome-review.content.ts`, the preview loop in
  `email-dispatch.service.ts`, and the `reflection` CLI all still mint daily
  editions down the onboarding path, which passes `options.onboarding`.

- **"Sundays at 10:30 a.m." spelled in copy** (`ReflectionPreferencesControl.tsx`,
  `welcome-sequence.content.ts`). The schedule is owned by `reflectionSendAt`
  and `nextReflectionSend`; two user-facing strings restate it, so changing
  the send hour would leave both promising the old time. Real, but the fix is
  larger than the problem: the web cannot import `@backend/*`, and prose like
  "every Sunday at 10:30 a.m." is not mechanically derivable from `"10:30"`
  and `day() !== 0` without a new core formatter. Revisit if the send time
  ever actually moves.

- **The reflection config propagation path** (`deploy-write-email-block.sh`,
  `_deploy-environment.yml`, `config.constants.ts`, `compass.config.ts`,
  #5321). Four sites must list each new key, which is the classic drift
  shape. Already closed mechanically: `deploy-email-config.test.ts` asserts
  the generated block *and* greps the workflow for both new `vars.` lines.
  Both of #5321's new keys were added to every site.

## 2026-11-19

Swept the merges that landed after the 2026-11-18 ledger (#5281, #5284,
#5289, #5290, #5291, #5292, #5293, #5299, #5312, plus dependency bumps);
#5288 and #5201 were prior sweeps' own output and are excluded. Gate step 1
was clean on the three named detectors: `bun knip` reports no unused files or
exports (the three standing config hints), `bun lint` passes every rule, `bun
type-check` passes. One finding, shipped as the removal of the dead
`sidebarShort` surface in `connection-health-copy.util.ts`. Everything below
was examined and kept.

- **`"edit-delete-this-only": hotkeyKeycaps("Mod+Delete")`** in
  `REGISTRY_RUNTIME_KEY_SOURCES` (#5289). The only row in that table that
  spells a hotkey inline instead of naming an `APP_SHORTCUT_BINDINGS` entry,
  which reads like the `WEEKS_PER_ROW` shape. It is not: only 7 of the ~60
  bindings have their `.hotkey` read by a handler at all, and the grid's
  runtime literals (`"Delete"`, `"Mod+D"`, `"Mod+C"`, `"Mod+V"`,
  `"Shift+Tab"`) predate this window. Folding one row would be a cosmetic
  half-fix of a file-wide convention. What the table owns, legend keycaps or
  runtime hotkeys, is a decision for a human; `shortcuts.registry.bindings`
  already pins registry rows to the table either way.

- **`useOpenLocationShortcut` importing `mapsUrlForLocation` from the event
  form** (#5312). One import edge from `@web/shortcuts` into
  `@web/views/Forms`, not a second copy: the shortcut and the form's link
  build the URL from the same function, so the Maps query string cannot
  drift. Moving the helper to a neutral module is a rename with no
  correctness or discoverability gain.

- **`upcomingCount = Math.max(3, meetings.length)`** in
  `reflection-content.ts` (#5290). The upcoming list is uncapped once
  meetings are present, so a heavy week prints every meeting. That is the
  stated point of the feature (highlight meetings), and bounding it is a
  product decision, not debt.

- **`nextStep`'s `plainUrl`** (#5290). Computed before the `utm_*` params are
  set, so the text email's link is untracked while the HTML href is tracked.
  Reads like an ordering slip; it is the normal split between a clickable
  href and a URL a reader retypes. Behavior change either way, so not a
  sweep's call.

- **`MeetLandingExample`** (#5292). 179 new lines next to the real guest
  flow, but it renders `PublicBookingPicker`, `PublicBookingSlotSummary` and
  `public-booking.format` directly; only the fixture availability and the
  demo host copy are local. Nothing to drift.

- **`getHorizontallyAdjacentTarget`'s caller** (#5299). The day/week branch
  is now a nested ternary three levels deep. Taste, and the three arms are
  the three real cases.

- **`ProviderDelayedToast` calling `useConnectGoogle()`** (#5284). The toast
  names the connection's own product ("Apple Calendar updates are delayed")
  while its Refresh button runs the Google refresh. Not a provider-name
  branch introduced here: `useConnectProvider` ignores `kind` for refresh and
  calls `refreshGoogleSync()` for every provider, so the toast matches the
  banner and the sidebar. Making refresh provider-aware changes behavior
  across every connection surface and belongs to a human.

- **Escalated, not swept: the shadowed `actionRequired` branches** in
  `connectionHealthCopy` (`connection-health-copy.util.ts`, from #5241). The
  `state === "actionRequired" || state === "disconnected" ||
  isReauthReason(...)` block always returns, so the later
  `actionRequired && consentRequired` and `actionRequired &&
  isRefreshReason(...)` blocks cannot run: an `actionRequired` connection
  whose reason is `workOverdue` or `providerErrors` is told "Calendar needs
  reconnecting" instead of the refresh copy the author wrote for it. Deleting
  the blocks would hide an intent; reordering them changes what users read.
  Left in place and reported.

## 2026-11-18

Swept the six merges that landed after the 2026-11-17 ledger (#5280, #5282,
#5283, #5285, #5286, #5287); #5279 was that sweep's own output and is
excluded. Gate step 1 was clean on the three named detectors: `bun knip`
reports no unused files or exports (the three standing config hints), `bun
lint` passes every rule, `bun type-check` passes. One finding, shipped as the
single `isOAuthCallbackQueryEmpty` rule that both OAuth callback doors now
gate on. Everything below was examined and kept.

- **#5283's 6,058-line Mac removal.** Checked for residue the detectors
  cannot see: dead branches and expired conditions rather than unused
  exports. The surviving trims are complete and deliberate.
  `oauth-state.ts` keeps a documented tolerance for legacy `d: true` so
  OAuth state tokens minted by the archived app still verify in flight, and
  `connection.routes.ts` drops the `desktop=1` redirect param with it. No
  orphaned branch found.

- **`BillingCheckoutRequestSchema` going `.strict()`** (#5283). The schema
  went from `{ returnTo: z.literal("desktop").optional() }` to
  `z.object({}).strict().default({})`, so a body carrying any property now
  fails parsing where it used to be ignored. That reads like a
  compatibility break next to the deliberate legacy tolerance kept in
  `oauth-state.ts` ten files away, but only the archived Mac app ever set
  `returnTo`, and the embedded web panels post no body at all. Nothing live
  can send a property for `.strict()` to reject.

- **`DESKTOP_QUICK_ADD_PALETTE_PLACEHOLDER`** (`more.cmd.constants.ts`). The
  name survives the Mac archival and reads like residue, but its only gate is
  `selectIsCmdPaletteCreateMode`, a live web palette feature. Renaming for
  consistency absent a correctness or discoverability problem is explicitly
  inadmissible. Left alone.

- **#5286's ring-color fix.** Replaced `gridEventSidebarEditingBoxShadow(indicatorColor)`
  with the `GRID_EVENT_SIDEBAR_EDITING_BOX_SHADOW` constant and dropped the
  `theme.getContrastText` fallback for `var(--text)`, net 33 lines removed
  across six files. A function collapsing to a constant once its only
  argument stopped varying is finished work, not a lead.

- **The `apple` early return in `shouldRelayProviderOAuthCallbackTelemetry`**
  (#5282). Sits one line above this sweep's finding and was deliberately not
  folded into it. `provider === "apple"` skips the relay because the form POST
  already recorded the callback, which is a fact about Apple's `response_mode`,
  not about whether the query carries anything. Emptiness is core's rule;
  double-count avoidance is this file's. They change for different reasons,
  so only the emptiness half moved.

- **`asNonEmptyString`** (`oauth-callback.analytics.ts`). A third private
  `length > 0` check over the same callback fields, which looks like the
  copy to fold next. It is not: it narrows four `unknown` values straight off
  the request (including `oauthErrorDescription`, which the emptiness rule has
  no opinion about) and it agrees with core's semantics rather than diverging
  from them. Noted here because if it ever starts trimming independently, the
  right move is to have it call the owning rule, not to add a fourth copy.

## 2026-11-17

Swept the five merges that landed after the 2026-11-16 ledger (#5271, #5273,
#5274, #5275, #5276); #5270 was that sweep's own output and is excluded. Gate
step 1 was clean on the three named detectors: `bun knip` reports no unused
files or exports (the three standing config hints), `bun lint` passes every
rule, `bun type-check` passes. One finding, shipped as the removal of both
stale `patchedDependencies` entries, which `bun install` reports on every run
in every worktree. Everything below was examined and kept.

- **`SettingsModal.tsx`'s `useState`-wrapped getter ref** (#5276). A
  `useState(() => ({ get current() { ... } }))` object standing in for a ref,
  so `OverlayPanel` reads `skipFocusRestoreRef.current ||
  closedForGuestAuthHandoff` at unmount rather than at render. It reads as a
  fake ref and is the kind of seam that spreads, but it cannot misbehave:
  `usePaletteAwareOverlayDismiss` returns a `useRef`, so the identity the
  getter closes over is stable for the component's life, and
  `closedForGuestAuthHandoff` is read through `getState()` precisely because
  unmount is after the store settled. Declined as taste: there is no mechanism
  by which it produces a wrong focus target. If a second overlay host needs
  the same unmount-time read, that is the point to name a
  `useLatchedSkipFocusRestore` hook, not now with one caller.

- **`closedForGuestAuthHandoff` not reset by `closeSettings`** (#5276). The
  flag latches true on the guest hand-off and is cleared by
  `openSettings`, `toggleSettings` and `beginGuestMeetingSetup`, but not by
  the plain `closeSettings`. Looks like a leak; is not one. Every path that
  mounts Settings again clears it first, and the flag is only ever read while
  Settings is unmounting, so a stale true can never reach a second dismiss.
  Resetting it in `closeSettings` too would be harmless but would also be a
  change with no failure behind it.

- **`isTransientSyncJobError` composing two predicates** (#5275).
  `RETRYABLE_NETWORK_CODES` in `provider-transient-error.util.ts` and
  `TRANSIENT_MONGO_MESSAGE_PATTERNS` in `mongo-network-error.util.ts` overlap
  on `ETIMEDOUT` and `ECONNRESET`, so the two look like one list split in
  half. They are not: the provider side matches an `error.code` property on
  HTTP/port failures, the Mongo side matches driver message text and error
  names, and `core` deliberately holds no mongodb runtime dependency. They
  change for different reasons, and the new function composes them by name
  rather than merging the tables. Correct as written.

- **The `FormCardIconRow` 20px line box** (#5271). The file now writes the
  `text-sm` line height five ways: `FORM_CARD_FIELD_LINE_HEIGHT = "1.25rem"`,
  `FORM_CARD_ICON_ROW_LINE_CLASSNAME = "h-5 leading-5"`, `leading-5` inside
  `FORM_CARD_FIELD_INPUT_CLASSNAME`, and the bare `leading-5` that #5271 put
  on the row when it dropped the `h-5` that was clipping multi-line guest
  content. That is the closest thing in this window to a class-2 divergence,
  and #5111 and #5271 are both evidence this alignment does break in
  practice. Declined anyway: all five literals sit in one 48-line file where
  they are read together, so there is no distant site that can drift
  unnoticed, and the row genuinely cannot reuse the constant because the
  `h-5` half is what it had to remove. Splitting a `leading-5`-only constant
  out would add an export to spare one literal. Revisit only if a sixth copy
  appears outside this file.

- **The gamebook `[[Key]]` markup** (#5274). `KEY_MARK = /\[\[(.+?)\]\]/`
  with `split` and an odd-index-is-a-key convention is a miniature parser in a
  static page, and `.filter((part) => part.text)` quietly drops empty
  segments. It is contained in one 40-line function, the story file is its
  only input, and a mis-marked line degrades to visible brackets rather than
  breaking the page. Not worth a PR.

- **The guest-overflow and holiday-memory fixes** (#5271). The holiday
  detection in `reflection-context.ts` matches
  `providerCalendarId.includes("#holiday@")` or `/\bholidays\b/i` on the
  display name, which is provider-shaped string matching in domain code and
  sits near the "never branch on a provider name" rule. It is a heuristic over
  calendar identity, not a provider capability branch, and tightening it is a
  product decision about what counts as a personal memory. Escalate rather
  than sweep if it ever misclassifies.

- **#5273's idempotency prefix bump.** `CHECKOUT_IDEMPOTENCY_PREFIX` went
  `v10` to `v11` because the create params changed, which is exactly what the
  comment above it tells you to do. A hand-maintained version counter looks
  like debt but is the cheapest correct mechanism here; deriving it from a
  hash of the params would be a fix larger than the problem.

## 2026-11-16

Swept the two merges that landed after the 2026-11-15 second sweep's ledger:
#5267 was that sweep's own output and is excluded, leaving #5268 and #5269 as
the candidates. Gate step 1 was clean: `bun knip` reports no unused files or
exports (the three standing config hints), `bun lint` passes every rule,
`bun type-check` passes. One finding, shipped as the legal links' footer jump
index deriving from `SOCIAL_LINKS`. Everything below was examined and kept.

- **#5268's `footerDigit` helper.** The digit beside a footer link now derives
  from `FAQ_ITEMS.length` instead of the hardcoded `String(index + 6)` and the
  per-link `digit:` fields it replaced. That is the same class of fix as this
  sweep's finding, already done one level up, and adding the sixth FAQ row in
  the same PR is what made it necessary. Finished work, not a lead.

- **`describedById` on `WelcomeFaqList`.** #5268 removed the FAQ hint
  paragraph and its `describedById=` from `WelcomeModal.tsx`, which leaves the
  prop looking orphaned, but `WelcomeGuideBody.tsx` still passes it for its own
  "Tip: Press a number" paragraph. Live, with one caller. Not dead code.

- **The `RETRO_TITLE_CLASS` / `titleClassName` escape hatch** (#5268,
  `AuthModal.tsx` and `OverlayPanel.tsx`). A class-name prop that overrides a
  component's default typography is the kind of seam that spreads, and this is
  now the eighth `font-[VT323,monospace]` literal. Declined for the reason the
  2026-11-15 second sweep gave for the other seven: they are byte-identical
  copies of a distinctive, greppable literal, none derives from a token, so
  none can silently disagree with another. `titleClassName` has exactly one
  caller and `OverlayPanel` keeps its default when the prop is absent, so
  nothing else moved. If the display font is ever swapped, name a `--font-pixel`
  token in `@theme` as part of that change.

- **The welcome FAQ and landing copy rewrites** (#5268, #5269). New questions,
  reworded answers, and a reshaped tour script, including the `tour_1_next`
  knot that gives both tour-stop-1 branches one shared continuation. Product
  copy iteration on a surface still being written, of the
  `reflection-life-image.ts` kind. The one structural thing #5268 touched that
  could diverge is this sweep's finding.

- **`useWelcomeJumpShortcuts`'s doc comment.** Says "1-6 toggle FAQ items",
  which matches the six rows in `FAQ_ITEMS` today, and the code itself reads
  `FAQ_ITEMS.length` rather than any literal. Prose that restates a derived
  count can age, but it cannot change behavior and no detector reports it.
  Noted rather than spent.

## 2026-11-15 (second sweep)

Swept the two merges that landed after the earlier 2026-11-15 sweep's ledger:
#5265 was that sweep's own output and is excluded, leaving #5264 as the only
candidate. (#5264 was still open when that sweep ran, which is why it deferred
the landing game "while #5264 is open"; that reason has now expired.) Gate step
1 was clean: `bun knip` reports no unused files or exports (the three standing
config hints), `bun lint` passes every rule, `bun type-check` passes. One
finding, shipped as the landing page's modifier-key detection moving into
`journey.js` and matching the app's `detectPlatform()` rule. Everything below
was examined and kept.

- **Seven `font-[VT323,monospace]` literals** across `WelcomeModal.tsx`,
  `WelcomeGuideBody.tsx` and `SomethingBrokeView.tsx` (#5264 added two).
  `@theme` in `index.css` owns font families and would naturally hold a
  `--font-pixel` token, so this looks like the three-overflow-predicates case
  one step further along. Declined anyway: all seven are byte-identical copies
  of a distinctive, greppable literal, and none of them derives from a token,
  so there is no asymmetry that could make two of them silently disagree. That
  is the "name an owner once if a fourth copy appears" nudge, which is
  consistency, not debt. If the display font is ever swapped, name the token in
  `@theme` as part of that change rather than folding these seven first.

- **`SignUpForm.tsx`'s inline `resolveModifier("Mod") === "Meta" ? "⌘" : "Ctrl"`.**
  Reads like a second copy of the Mod display rule that `ShortcutLabel.tsx`
  owns, but it cannot disagree with it: `resolveModifier("Mod")` returns
  `"Meta"` exactly when `detectPlatform() === "mac"`, which is the same
  condition that makes `ShortcutLabel`'s `metaIcon` the Command glyph. The only
  difference is text instead of an icon component, which is what that key needs
  inside a prose sentence. Not a drift.

- **`ShortcutLabel.tsx`'s `WindowsLogoIcon` branch.** Unreachable for a `"Mod"`
  token for the reason above, and no call site passes an explicit `"Meta"`,
  `"cmd"` or `"command"` token today, so the branch never renders. It is
  defensive cover for the aliases `ShortcutKeys.tsx` deliberately accepts
  rather than a mistake, and it predates this window. Noted rather than spent.

- **#5264's typing-toggle removal.** Checked by hand because `knip` does not
  follow this static page: `INSTANT_KEY`, `instant`, `setInstant`,
  `instantButton`, the `#instant` button and its CSS block all went together,
  and the only `instant` left in `src/landing/` is an unrelated word in a
  comment about skipping feeling instant. Nothing dangling.

- **The landing page's visual polish** (`crt.css`, the terminal-key pills, the
  fixed card height, the pixel-font welcome headings). Three feature PRs in two
  days on a surface that is still being designed. Visual design iteration on a
  product surface, of the `reflection-life-image.ts` kind, not structural debt.
  The one thing taken from #5264 is a correctness divergence, not its shape.

## 2026-11-15

Swept the 4 merges that landed after the 2026-11-14 sweep's ledger (#5259,
#5261, #5262, #5263); #5257 was that sweep's own output and is excluded. Gate
step 1 was clean: `bun knip` reports no unused files or exports (three standing
config hints), `bun lint` passes every rule, `bun type-check` passes. One
finding, shipped as the command-palette all-day shortcuts reading
`APP_SHORTCUT_BINDINGS` / `KEYMAP`. Everything below was examined and kept.

- **Onboarding unification** (#5259). WelcomeKeyboardShortcutsStep is gone; the
  practice path now hands off from ShortcutShowcase. Sign-up Mod+digit jumps use
  `AUTH_SIGNUP_FIELD_DIGITS_BY_KEY` (name/email/password) rather than
  `KEYMAP.jumpFormField` (event-form 0-9). Shared shape, not shared intent: the
  two lists would diverge under a plausible next field. Toast chrome and
  NoticeCard already share panel tokens; no parallel copy left.

- **The landing game** (#5262, #5263). 1,500 lines of new static page plus a
  Kit reminder route, still being polished in-flight by #5264. New code, not
  debt; a sweep the day after a feature lands is the worst time to judge its
  shape. `LANDING_PATH` / `LANDING_HTML` / `LANDING_ASSET_DIR` already live in
  one module that the Dockerfiles, `copy-static-assets`, `dev.ts`, and
  `serve-web` import. Leave it while #5264 is open.

- **Signup digit-jump vs form digit-jump.** Same hold-Mod gesture, different
  target tables. Folding them would couple onboarding field order to the event
  form's DOM order.

- **`ts_code_files` in `detect-code-changes.sh`.** Still the 2026-11-14 leftover
  alias. Nothing new; still not spent.

## 2026-11-14

No finding. Two merges landed after the 2026-11-13 sweep: #5255 was that
sweep's own finding and is excluded as its output, leaving #5256 as the only
candidate. Gate step 1 was clean: `bun knip` reports no unused files or
exports (three standing config hints, down from four now that the native
tree is gone), `bun lint` passes every rule, `bun type-check` passes.

- **The native repository extraction** (#5256, 908 deleted files). A move this
  large is the likeliest place for a dangling reference, since no detector
  follows shell, workflow, or Markdown paths, so each deleted non-resource
  path was grepped against the remaining tree. The three hits are all
  deliberate: `docs/README.md` rewrites its five desktop links to
  `compass-calendar-mac` blob URLs rather than leaving them local,
  `agent-loop-routine.test.ts` asserts `existsSync(".github/workflows/test-macos.yml")`
  is `false` as a boundary guard, and `desktop-menu-shortcuts.contract.ts`
  mentions `CompassKitTests` in a comment about who consumes the shared
  export. Nothing left behind in `package.json`, `knip.json`, or the
  workflows.

- **`detect-code-changes.sh` losing its `contracts` output** (#5256). The
  `apps/calendar-macos/**` filter and the `contracts` leg were removed
  together with their nine-argument `write_outputs` positions, and
  `detect-code-changes.test.sh` dropped the two macOS cases and renumbered
  every expectation in the same commit, so the detector and its fixture
  cannot drift apart. `contracts:swift` itself is retained and repointed from
  a hardcoded `apps/calendar-macos/...` path to `COMPASS_MACOS_DIR`, with the
  native side owning the check per `macos-repository-boundary.md`.

- **`ts_code_files="$code_files"`** in `detect-code-changes.sh`. Now a
  pointless alias, left where the macOS exclusion used to compute it. Taste,
  not debt: nothing can diverge, no tool reports it, and the name still
  carries the "TS, not native" meaning through the pipeline below it. Noted
  rather than spent.

- **`test-repository-boundary.yml`** (#5256). Its job is named `macos` on
  purpose, to supply the context the organization ruleset still requires
  while the native repository owns the real rollup; a rename would hang every
  PR on a check that never reports. The `grep -RE 'runs-on: +macos-'` arm sits
  inside an `if`, so its no-match exit status cannot trip the step's `bash -e`.
  Verified, not changed.

## 2026-11-13

Swept the 8 merges that landed after the 2026-11-12 sweep's own output (#5239,
#5241, #5244, #5248, #5249, #5251, #5254, and #5236 which landed after that
sweep ran); #5240 was that sweep's finding and is excluded as its output. Gate
step 1 was clean: `bun knip` reports no unused files or exports (only the four
standing config hints), `bun lint` passes every rule, `bun type-check` passes.
One finding, shipped as the core-owned command submit deadline. Everything
below was examined and kept.

- **`provider-transient-error.util.ts` and its four call sites** (#5244). The
  new shared module is imported by `google-error.ts`, `microsoft-error.ts` and
  both calendar adapters rather than restated at any of them, which is the part
  that would have mattered. `providerHttpResponseFacts` handles both `Headers`
  and a plain record because gaxios and `fetch` disagree on header shape, not
  because anyone duplicated it.

- **`isRetryableProviderHttpStatus`'s `status === 503 || status >= 500`** in
  `provider-http-retry.util.ts`. The `503` arm is subsumed by `>= 500`, so it is
  genuinely redundant, but no tool reports it, nothing can diverge, and the
  explicit arm documents the Graph throttling case next to `429`. Noted rather
  than spent: a two-token edit is not worth a PR, and folding it would make the
  next reader look up whether 503 was deliberate.

- **`microsoftGraphRequest`'s separate `parseJsonOrEmpty` and
  `readGraphJsonBody`** (#5244). Two JSON readers on one request path, but they
  want opposite things: the `emptyOk` path swallows a parse failure because
  Graph DELETE has no body, while the normal path must rethrow a `SyntaxError`
  carrying response status and content-type so the new transient classifier can
  see it. Folding them would have to reintroduce the distinction as a flag.

- **`event-mutation-user-message.ts`** (#5248). Adds `syncUnavailablePendingMessage`
  and `providerSaveBrandName` beside the existing product-name map. Two provider
  name maps in one file looks like debt, but they are different copy registers
  ("Outlook" in progress copy, "Microsoft Calendar" in failure copy) and the
  module is already the single owner both web and sync import from.

- **`job.repository.ts`'s `$min` to `lastErrorAt` swap plus the new
  `inFlightProviderErrors` probe** (#5251). The probe is a fourth near-identical
  `findOne` in `nextRunAfter`'s candidate list. Shared shape, not shared intent:
  each candidate reads a different state/failureClass pair and the sort keys
  differ, so a generic helper would take the whole query as a parameter and save
  nothing.

- **`calendar-list.translation.ts`'s `map` to `flatMap`** (#5254). A
  seven-line filter-in-place with the retention rationale in a comment. Smallest
  correct shape for the fix; a separate predicate would add a name for a
  one-line condition.

- **The macOS shift+arrow nudge** (#5236, 1,293 added lines across
  `DraftNudge.swift`, `NativeCalendarRootModel+FocusedEventNudge.swift` and
  `EventEdgeNudgeBridge.swift`). Large, but it is a new feature with 819 lines
  of that total in two new test suites, and `DraftNudge.swift` is pure
  computation the model delegates to rather than a layer over existing code.
  New code, not debt; a sweep the week after a feature lands is the worst time
  to judge its shape.

- **`.github/scripts/` XCTest exit detection** (#5239). Three shell scripts
  including a self-test and a captured failure sample. Load-bearing mess of the
  `rolling-backend.sh` kind: `swift test` exit codes and log formats are the
  ugly part, and the self-test pins the detector against a real 43186705883 log.

## 2026-11-12

Swept the 18 merges that landed after the 2026-11-11 sweep (#5098, #5111, #5218
to #5224, #5228 to #5238); #5217 was that sweep's own finding and is excluded as
its output. Gate step 1 was clean: `bun knip` reports no unused files or exports
(only four config hints), `bun lint` passes every rule, `bun type-check` passes.
One finding, shipped as the zone-less-primary fix in the macOS
`CalendarTimeZoneHint` mirror. Everything below was examined and kept.

- **The day-view column fallback chain, web vs macOS** (#5229, #5232).
  `DayCalendarColumns.swift` resolves its no-events fallback as "first primary,
  then first ordered calendar", while web's `getDayViewCalendars` goes through
  `getDefaultTargetCalendar`, which additionally requires the primary to be a
  *writable provider* calendar and falls back to the local calendar before the
  first ordered one. So a user whose primary is read-only gets a different
  single fallback column on each platform. Real, but not a sweep's to settle:
  mirroring web needs `isWritableProviderCalendar` and `getLocalCalendar`
  semantics CompassKit does not model, which is a contract decision, and #5232
  is a same-day parity follow-up to #5229 that extends rather than reworks it.
  Flagged for a human instead.

- **`EdgeFocusHint.swift` mirroring `edge-focus-hint.parts.ts`** (#5231).
  The three `modeAnnouncements` strings and the `Tab` keycap are restated as
  Swift literals where web derives them from `KEYMAP.edgeFocus.hotkey`. Inherent
  duplication of the `remainderMasterId` kind (2026-11-10): CompassKit cannot
  import `@compass/core`, and the two sides render different shapes anyway
  (keycap parts vs prose). Landed today and still being extended by #5234;
  not a lead.

- **`wholeEventMoveKeys` hardcoding the timed arrow list** in
  `edge-focus-hint.parts.ts` (#5231), beside `edgeMoveKeys` deriving its timed
  case from `KEYMAP.moveEvent.timedEdgeKeycaps`. Looks like the `WEEKS_PER_ROW`
  shape, but there is no owning export being drifted from: `KEYMAP.moveEvent`
  publishes `keycaps` (a two-key teaching list) and `timedEdgeKeycaps`, not the
  five-key whole-event list. Naming one to remove a one-line literal is a fix
  larger than the problem.

- **The sub-hour relative-time copy change** (#5098). Touched 13 files across
  web and Swift to say "min" instead of "minutes", including three `connect`
  copy modules. Wide but mechanical, and the shared copy already lives in one
  module per surface.

- **`self-host/rolling-backend.sh` drain probe** (#5220, #5222). 93 added lines
  of shell with a bounded probe loop and a posix-safe status readback. Load-bearing
  mess of the `date-picker-keyboard-dom.util.ts` kind: ugly because `/bin/sh`
  portability and container draining are ugly. Four new `.test.sh` suites pin it.

- **`sync-token-unsupported` throttling** (#5218, #5219). Adds a snapshot
  throttle and an etag probe normalizer next to the 2026-11-11 entry's retry
  constants. Extends that area rather than restating it; the constants are still
  imported, not re-literalled.

## 2026-11-11

Swept the 9 merges that landed after the 2026-11-10 sweep (#5209 to #5216 plus
#5177); #5207 was that sweep's own finding and is excluded as its output. Gate
step 1 was clean: `bun knip` reports no unused files or exports, `bun lint`
passes every rule, `bun type-check` passes. One finding, shipped as the shared
subscription renew window (`DEFAULT_RENEW_BEFORE_MS`). Everything below was
examined and kept.

- **The duplicated observation guard on the RSVP claim path** (#5213).
  `host-guest-rsvp-notice.service.ts` short-circuits when the latest
  observation already equals `noticedObservationId`, and
  `stampNoticedAt` rejects the same pair again in the repository. Two
  statements of one predicate, which normally reads as debt, but this is
  deliberate depth on a concurrency path: the repository guard is the
  authoritative one (it sits in front of the CAS filter), the service one only
  saves a round trip. They cannot drift into harm, because the authoritative
  copy is the one that decides. Removing either reopens the double-claim bug
  #5213 and #5214 were written to close.

- **`SYNC_TOKEN_UNSUPPORTED_RETRY_AFTER_MS` beside
  `WATCH_UNSUPPORTED_RETRY_AFTER_MS`** (#5212). Both are 24h, and
  `clearSyncTokenUnsupportedByConnection` is a near-exact parallel of
  `clearWatchUnsupportedByConnection` with a different field. Shared shape, not
  shared intent: one is the re-probe cadence for a push channel the provider
  refuses to open, the other for a calendar whose sync tokens never survive.
  They can plausibly diverge (a token re-probe is cheaper than a watch call),
  so folding them into one constant or one generic clear would couple two
  independently tunable knobs. Both are already imported from
  `sync-token-unsupported.ts` at their use sites rather than restated as
  literals, which is the part that would have mattered.

- **#5213 and #5214 as a pair.** Two same-day PRs hardening one claim path look
  like churn, but #5214 extends #5213's watermark CAS to `modifiedCount` and
  adds a parallel-stamp stress test rather than reworking it. Not a sweep lead.

- **Three private overflow-clipping predicates in web.**
  `date-picker-keyboard-dom.util.ts` (per-axis scroll container),
  `shift-hint-visible-rect.ts` (`isClippingOverflow`, per-axis clip rect) and
  #5211's new `clipsOverflow` / `descriptionLinkChromeBoundary` (combined
  overflow, nearest clipping ancestor) each inspect computed overflow. None is
  a shared export the others re-implement, and the three want different
  semantics, so there is no owning module being drifted from. Left alone, and
  noted here: if a fourth copy appears, the right move is to name an owner
  once, not to fold these three.

- **`AsyncTestGate.waitForTest` / `AsyncTestSignal.waitForTest`** (#5216,
  `StoreTestsSupport.swift`). Two near-identical timeout wrappers around a
  throwing task group. A shared generic helper is roughly the size of the
  repeat it removes, and the file is mid-change: #5215 and #5216 both hardened
  it inside two days. Swift test support, no production path.

- **#5211's floating link chrome.** `size()` middleware plus an ancestor walk
  against `@floating-ui` and browser overflow. Load-bearing mess of the
  `date-picker-keyboard-dom.util.ts` kind: ugly because clipping is ugly.
  Touch only for a real defect.

## 2026-11-10

Swept merges after #5187 (2026-11-09 afternoon through #5197). One finding,
shipped as #5201 (`HostGuestRsvpSummarizeReplySchema` and the detector now
use `RsvpResponseStatusSchema` instead of a parallel three-value enum and
Set). Everything below was examined and kept.

- **Date-picker hint cluster** (`EventFormDateField.tsx`,
  `LifeBirthDateField.tsx`, `date-picker-keyboard-dom.util.ts`,
  `contextual-hint-tiers.ts`, sidebar month-picker hints from #5195). Off
  limits under the 30-day churn guard. Prior sweeps already split key
  semantics from form closed-field behavior and named the keyboard-DOM
  helper as load-bearing mess.

- **Timezone city search** (`city-timezone-search.ts`, web catalog, macOS
  `CityTimezoneSearch.swift`). Web imports the core search; native consumes
  the exported JSON index. Swift's Florida-only multi-zone caption is a
  platform port, not a silent copy of `US_STATE_NAMES`. Widening it would
  change macOS copy.

- **Event color merge** (`merge-editable-content-color.ts`). #5189 already
  owns the rule in core; web optimistic merge and sync `mergeUpdateContent`
  call it. Native draft mapping is a generated-payload port, not a second
  TypeScript copy.

- **Focus chrome contrast** (`calendar-accent.util.ts`,
  `GridEventFocusChrome.swift`). `LIGHT_PAGE_PAPER` and the two `3` floors
  sit in the owning web module next to each other; Swift reimplements WCAG
  math because it cannot import the web helper. Folding the two `3`s is
  taste. Touch only for a real contrast defect.

- **Reflection send time vs copy.** `reflectionSendAt` uses `10:30`;
  Settings and welcome copy say "10:30 a.m." Schedule time and user-facing
  cadence copy can change independently, same as the section-cap judgment
  on 2026-11-09.

- **Copy/paste placement** (#5194). Web `paste-placement.util.ts` and macOS
  paste-preview stores are platform parallels with different draft models.

- **Booking claim limiter** (#5193 / #5196). `scope` is already gone;
  guest RSVP and new-meetings keep separate limiter instances because a
  claim on one must not suppress the other.

- **Guest RSVP observation record** uses `AttendeeResponseStatusSchema` on
  purpose: storage is the detector's output plus identity fields. Tightening
  it to RSVP-only would be a schema change without a current write that
  needs it. The HTTP claim schema stays aligned with that stored shape.

- **CI macOS queue** (#5197). Workflow config, not domain duplication.

- **Prior sweep output.** #5184, #5186, #5187, #5191, #5196 are finished
  work, not leads.

## 2026-11-10

Swept the 17 merges that landed after the 2026-11-09 sweep (#5189 to #5206).
Gate step 1 was clean: `bun knip` reports no unused files or exports, `bun lint`
passes every rule, `bun type-check` passes. One finding, shipped as the macOS
occurrence-id separator fix (`ProjectRecurringEdit.swift`). Everything below
was examined and kept.

- **Hand-rolled SHA-256** (`packages/core/src/util/sha256-hex.util.ts`). #5200
  replaced `node:crypto` in `series-split.ts` with a 95-line SHA-256 so #5204
  would not pull a crypto polyfill onto the web boot graph. Reimplementing a
  primitive looks like debt, but the constraint is real (the function is
  synchronous, used in optimistic client paths, so `crypto.subtle` cannot
  serve it) and the file is pinned by known-true vectors. Fuzzed against
  `node:crypto` over 2,415 inputs (block and padding boundaries, multi-byte
  UTF-8, random): zero mismatches. Keep.

- **`remainderMasterId` mirrored in Swift** (`SeriesSplit.swift` via CryptoKit).
  Two implementations of one rule, which is normally the strongest debt class,
  but the duplication is inherent: CompassKit cannot import `@compass/core`.
  Closed mechanically instead, by pinning the same vector on both sides, so
  the mirror can no longer drift silently.

- **Residual: the timed fallback in `recurrenceIdString`.** The web normalizes
  a non-composite id's recurrenceId with `new Date(start).toISOString()`; Swift
  returns `payload.start.rawValue` as stored, and for an all-day event returns
  a bare date where the web returns `${start}T00:00:00.000Z`. Reachable only
  when an occurrence carries no composite id. Normalizing needs a date-parsing
  decision on the Swift side and changes behavior, so it belongs to a human,
  not to a sweep.

- **The macOS demo id convention.** `DemoSeedFixture.swift` composes local
  occurrence ids with `|` while `LocalEventExpansion` and `LocalOccurrenceKey`
  use `::`. Converting the demo seeder would touch its UI-test launch args and
  six test files and would change what a demo store holds. That is a contract
  decision, not debt a sweep may settle: the split projection now reads both
  formats and only ever mints the canonical one.

- **#5204 and #5205 as a pair.** Two same-day PRs on one split path look like
  churn, but #5205 extends the repointing to the remainder master rather than
  reworking #5204. Not a sweep lead.

## 2026-11-09

Swept 2026-11-02 to 2026-11-09, 50 merges. One finding, shipped as #5187
(`WEEKS_PER_ROW` in the life PDF grid). Everything below was examined and
kept.

- **`providerVersion` normalization** (`packages/sync/src/storage/contracts/`,
  `event.repository.ts`). Converged on a shared
  `NullableProviderEventVersionReadSchema` used by both `EventReadSchema` and
  `DeletionMarkerReadSchema`, with the legacy-empty rationale in comments.
  #5146 already did the sharing; #5121, #5126 and #5128 are the history of
  getting there, not leftover duplication.

- **Date-picker key utils** (`date-picker-keys.util.ts`,
  `eventFormDateFieldKeys.util.ts`). The split is deliberate and is the point
  of #5184: the first owns key semantics shared with Mac parity, the second
  owns closed-field behavior that needs the form's text and committed date.
  They change for different reasons. Folding them recouples the event form to
  the picker.

- **`date-picker-keyboard-dom.util.ts`**. Load-bearing mess. CSS-class
  queries, `requestAnimationFrame`, and a bounded 8-iteration scroll loop
  against `react-datepicker` internals and browser scroll behavior. Ugly
  because the problem is ugly. A tidier version that regresses keyboard focus
  or scroll reveal is a net loss. Touch only for a real defect.

- **`reflection-life-image.ts` typography churn**. Six PRs in the window
  (#5154, #5156, #5158, #5163, #5166, #5169) iterating header, footer,
  legend, and type on a 132-line SVG renderer. That is visual design
  iteration on a product surface, not structural debt.

- **`renderReflectionLifePng` exported for tests only.** Used by
  `renderReflectionLifePdf` and the test file. Keeping the SVG, PNG, and PDF
  layers independently testable is worth one export; `knip` agrees it is
  consumed.

- **Section caps of 3 in `reflection-content.ts`.** `recent.slice(0, 3)`,
  `upcoming.slice(0, 3)` and the memories cap look like one repeated
  constant, but the selector's cap bounds work and the renderer's bounds
  display. Naming them as one constant would couple two independent product
  decisions.

- **Repo-wide.** `bun knip` reports no unused files or exports; `bun lint`
  passes every rule, including the Tailwind semantic-color, barrel, and
  locator checks.
