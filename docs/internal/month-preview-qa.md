# Unlisted Month preview QA

The Month preview is reachable by direct URL. It is not access control:
someone who has the URL can open it, subject to the normal calendar auth
and data rules. Week remains the default. Do not add Month to the
production view picker, command palette, public shortcut list, or onboarding
until the public rollout decision.

## Preview checks

- Open a bare and a dated Month link in a production build. Refresh the dated
  link, switch Month → Day and Month → Week, and confirm the chosen date and
  focus survive the supported round trips. Check that Week's picker, command
  palette and M shortcut do not advertise Month.
- On a focused date, verify Shift+C, arrows to shrink or extend, Home/End to
  select a boundary, active-edge flip, crossing a month, cancellation, and
  saving through the normal editor. Open a saved all-day item with
  Shift+Enter in the agenda and test that resizing saves once.
- Open a quiet day from its date label without a keyboard; close the agenda
  and verify the original cell receives focus. Check crowded days with F,
  including a double-digit event number.
- Compare overlapping and spread-out days against Week, including overnight
  events and repeated fall-back times. The time strip is a wall-clock
  overview, not a drag or resize surface.

## Before advertising Month

- Check VoiceOver/Safari and NVDA/Chrome: focused date, selection and event
  count, month crossing, event numbers, and focus after closing the agenda.
  Inspect text and indicator contrast in both themes with the sidebar open
  and closed. Axe can leave contrast candidates indeterminate.
- Use controlled Google, Microsoft and Apple calendars to verify range reads,
  recurring instances, calendar visibility, read-only and busy redaction,
  and refresh after a provider change. Mocked rollback and local recurrence
  tests are not proof of provider parity.
- Week/Day in-place timed drag, graphical edge resize and timed-draft
  movement are not Month features. Keep the date-first keyboard workflow
  rather than copying hourly-grid interactions without a use case.
