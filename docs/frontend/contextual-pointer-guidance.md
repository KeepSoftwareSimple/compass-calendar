# Pointer actions and shortcut tips

Clicks work normally. In Day and Week, click an empty timed slot or the
all-day row to start a draft. Day uses the writable calendar you clicked.
Click an event to open its details, or right-click for event actions such as
Edit, Duplicate, Hide, Delete and color. Read-only calendars keep their write
restrictions. A click does not replace an unsaved draft.

In Month, click a date to see its agenda. The agenda offers timed and all-day
creation even on dates with events. A focused all-day event can be adjusted
from the agenda; click dates in the grid to set the range, and use Start or End
to choose the edge. Month remains an unlisted preview. Life keeps its
clickable week grid and teaches its own navigation shortcuts.

A completed pointer action may show a brief keyboard tip with the equivalent
keys. The tip does not take focus or block the action, and keyboard activation
does not trigger a click tip. Tips share a budget of at most three per session,
one visible at a time. Each stops after being taught in the session or after
the user has used that shortcut. The Explorer level, muted tips, permanent
dismissal, and app lock suppress tips. Touch still performs the action.

The shared policy lives in `shortcuts/pointer-intent/pointer-hint.teach-policy.ts`.
Controls teach through `pulseClickTaughtShortcut`; Day and Week slot clicks
also send the existing anonymous pointer-intent telemetry.
