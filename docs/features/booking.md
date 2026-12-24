# Compass Calendar Booking

Public scheduling for Compass Cloud (`https://compasscalendar.com`). A host
turns on a Meeting page in Settings, picks weekly hours and a destination
calendar, and shares a `/meet/:username` link. Guests pick an open time,
confirm, and can later cancel, edit their details, or reschedule from the
links in the invite.

The calendar provider emails the guest the invite when Compass creates
the calendar event with `invitation: "all"`. The host gets a short alert
email from Compass when a guest books, cancels, or reschedules (see Host
notice). Compass emails the guest only when the host turns on guest
emails (see Guest emails).

## Status

Booking is enabled in every runtime environment, including production
(`isBookingEnabled` in `packages/core/src/util/env.util.ts`). Guest `/meet`
runs in **`apps/booking-web`**: its own frontend image and deploy pipeline
on the same Compass Cloud host (shared VPS, MongoDB, API, and Sync). Caddy
on that host routes `/meet/*` to the booking-web container; calendar-web
no longer serves those guest paths. Booking rules and reservations stay in
the API monolith; there is no separate Booking service.

## Public URL

`https://compasscalendar.com/meet/:username`

Example: `https://compasscalendar.com/meet/tyler-dane`

The username is a `bookingSlug` on the host's Meeting page. Hosts choose it
in Settings before or after enabling. Interior hyphens are allowed (for
example `tyler-dane`). Changing the address keeps the old one (up to five, newest last, in
`previousSlugs`): old links still open the same page, and no other host
can claim them. The host can switch back to an old address.

Legacy `/book` username, cancel, reschedule, and confirmed links still
work through client-side redirect routes that keep the search params
(`?token=` rides on cancel and reschedule links). API paths stay
`/api/booking/*`.

The guest's selection lives in `/meet/:slug` search params
(`?month=&date=&slot=&tz=`): Back returns from the details step to the
picker, refresh keeps the selection, and the link is shareable. Invalid
params drop to defaults; they never error.

Hosts can pre-fill the details step by adding `?name=` and `?email=` to
the link (for example
`/meet/tyler-dane?name=Ada%20Lovelace&email=ada%40example.com`). The guest
can still edit both. Telemetry drops these params from booking URLs.

Confirmation permalink: `/meet/confirmed/:reservationId?token=…`.
The cancel (and post-confirm edit) capability is that unguessable token,
not the reservation id. Just-confirmed navigation writes `?token=` into
the permalink so a reload, bookmark, or self-sent link keeps cancel and
edit. The public reservation GET does not return `cancelUrl` or the
token. A permalink without `token` still shows the booking from GET,
with no cancel or edit actions. Cancel and reschedule links always appear in
the event description because guests cannot add other attendees.
Reschedule copy stays history-only.

Cancel: `/meet/cancel/:reservationId?token=…`.

Reschedule: `/meet/reschedule/:reservationId?token=…`.

Reserved slugs (never allocated): `week`, `day`, `life`, `auth`, `api`,
`cleanup`, `book`, `meet`, `cancel`, `confirmed`, `reschedule`, `p`,
`settings`, `admin`, `login`, `logout`, `signup`, `invite`, `calendar`.

### Landing page

Bare `/meet` (and `/meet/`) is the landing page for the Meeting feature,
rendered by `apps/booking-web/src/landing/MeetLandingPage.tsx`. It explains
meeting pages and points every call to action at `/meetings?meetingSetup=1`,
the same guest setup hand-off the footer uses (see "Guest setup"), so a visitor
who never wants the keyboard calendar can still go from search result to a
live page without a second entry point. Signed-in hosts get their
meeting settings from the same link. The page has no auth awareness and calls no
API. Not-found states (unknown `/meet/*` paths, unknown or disabled slugs)
link back to `/meet`. Bare `/book` stays not-found.

The booking-web `index.html` is one shell for the landing page and every
host page, so it carries a generic description, `robots index, follow`, and
Open Graph tags, but no `canonical` and no `og:url`: a static canonical
would tell crawlers every `/meet/:slug` page duplicates the landing page.
Pages set their own `document.title` at runtime.

### Slug allocation

Compass users have `name` and `email`, not a username
(`packages/core/src/types/user.types.ts`). When the host opens Meeting
Settings before a draft exists, the guided setup wizard starts on the
address step with `suggestedSlug` under the `.../meet/` prefix. **Continue**
(Mod+Enter) on that step saves a disabled draft (`PUT` with
`enabled: false` and the seeded defaults) so "That address is already taken"
shows on that step. Reopening Settings later lands on the full form with
the switch off when a slug is stored. The host may replace the address
later under More options; a draft keeps its chosen address even while
disabled.

When no slug is stored yet and the host enables without choosing one,
allocate `bookingSlug` once:

1. Slugify `name`: lowercase, keep `[a-z0-9]` only, so `Tyler Dane`
   becomes `tylerdane`.
2. If the result is shorter than 3 characters, slugify the email
   local-part the same way.
3. If still too short, use `user` plus the last 6 characters of the user
   id.
4. Truncate to 32 characters.
5. If the candidate is reserved or already taken, append `2`, `3`, …
   until unique.

Store the slug on a booking-owned profile row keyed by Compass user id
(not on Sync connection records). Unique index on `bookingSlug`.

## Product shape

v1 is **one Meeting page per Compass user**, offering one to three
meeting types (see Meeting types).

### Host

The host must be an authenticated Compass user with a healthy,
writable calendar connection. Anonymous IndexedDB users do not get a
booking link. Password-only users see a connect-Google prompt in
Settings, not a broken public page.

### Guest setup

A signed-out visitor can start the guided meeting setup from any
"Get a free booking link" or "Set up your meeting page" link
(`/meetings?meetingSetup=1`). The wizard runs full screen in
`MeetAppView`, with no calendar behind it. The older `/?meetingSetup=1`
still works and runs the same wizard in Settings over the calendar. Each
step writes a draft to browser local storage. On the
go-live step, **Sign up to go live** closes Settings and opens sign-up
while keeping the draft. After sign-up (email or OAuth), Compass
reopens Meeting settings on the go-live step with the draft restored
and the destination calendar reset to the first writable calendar they
can use. The draft clears only when go-live succeeds, same as a
signed-in host. While guest setup is active (including the sign-up
hand-off) the first-visit welcome modal stays out of the way: that visitor
came for a meeting page, not the keyboard pitch.

Compass Meetings also runs as its own app at `/meetings`: `MeetAppView`
shows Meeting settings full screen, with no calendar around it. A
signed-in visitor to `/meet` goes straight there, the same way the
homepage sends signed-in visitors to `/week` (an inline script in the
`/meet` landing HTML reads the `compass.auth` hint). The `/meet` landing's
Log in link also opens `/meetings`. On a computer the header has a
Calendar link and the footer a line that opens Compass Calendar, so a
Meet user never has to set the calendar up to use Meet. Signed-out
visitors at `/meetings` see a Log in prompt and a **Get a free booking
link** button that starts the guest wizard, so a reload mid-setup is not a
dead end. The tab title there is "Compass Meetings".

On a phone the calendar is not available, so `MeetAppView` also shows in
place of the mobile gate for anyone signed in and for a visitor who
followed a `meetingSetup=1` link. The same wizard, sign-up hand-off and
live settings run there; Settings does not open its modal for Meeting on a
phone or on `/meetings`. A short footer line points to the full calendar
on a computer.

Host administration also lives in Settings as Meeting. The internal name
remains Booking page (`SettingsPage` includes `"booking"` in
`apps/calendar-web/src/settings/settings.store.ts`). There is no dedicated
`/booking` host app in v1.

### Host notice

When the host opens Compass, when the tab becomes visible after at least five
minutes, and when a calendar sync push arrives (about every ten seconds at
most), Compass claims unannounced guest actions and shows one toast. One
booking: `Bob booked a meeting: Thu, Sep 24, 12:00 PM`. One cancel:
`Bob cancelled: Thu, Sep 24, 12:00 PM`. One reschedule: `Bob moved a meeting
to Fri, Sep 25, 1:00 PM`. Several: `3 meeting updates since you last looked.
Latest: Bob moved a meeting to Fri, Sep 25, 1:00 PM`. Show moves the week
view to that meeting's `slotStart` (for a cancel, the slot that was freed).
Times use the host's effective timezone. Claim scans `lastGuestActionAt`
(create, cancel, and reschedule success) after `hostNoticedAt`; rows that
predate the cursor are never announced. The same guest actions also send
the host an alert email (`packages/backend/src/email/booking-host-email.*`),
with a footer link to turn those emails off.

Guest RSVP replies on events the host organizes are recorded during calendar
sync (first observed time per guest response change), then claimed like new
meeting notices: on mount, tab focus (five-minute floor), and SSE
`eventsChanged` (ten-second floor). Copy labels the slot as the meeting, for
example `Jen accepted (meeting Mon, Nov 23, 11:00 AM)`. Several unclaimed
replies use `since you last looked` or `while you were away` when sync first
saw the reply more than a few minutes ago. `hostGuestRsvpNoticeState` on the
API database and `host_guest_rsvp_observations` on the sync database back
the cursor. Grid card styling still covers replies when no toast fired (see
RSVP-aware grid cards below).

### Guest

The guest is unauthenticated. They open the public URL, pick a day on
the **month grid** and a time from that day's list, shown in **their
timezone** (browser default, overridable), enter name + email (optional
notes, labelled with the host's question when one is set), answer any
extra questions the meeting type asks, and confirm. They do not need a Compass account.

```mermaid
flowchart TD
  load["Open /meet/:slug"]
  picker["Two-pane: month grid + day's times"]
  details["Your details"]
  permalink["/meet/confirmed/:id"]
  cancel["/meet/cancel/:id"]
  reschedule["/meet/reschedule/:id"]
  load --> picker
  picker -->|select a time| details
  details -->|Change time| picker
  details -->|Confirm meeting| permalink
  permalink -->|tokenized cancel URL| cancel
  permalink -->|tokenized reschedule URL| reschedule
  reschedule -->|reuse picker| picker
  reschedule -->|POST new slot| permalink
```

Public booking uses `light-beach` when `compass.theme` is unset. A
stored theme wins.

### Guest keyboard path

Public booking is click-first and fully keyboard operable. Visible
focus uses the accent ring. Intended Tab order on the picker:

1. **Skip to open times** (focus-revealed link) jumps to **Pick a time**,
   skipping the month grid.
2. Timezone control, then previous/next month, then one tab stop on the
   selected day (arrow keys move among available days). Unavailable days
   stay out of the tab order, keep `aria-disabled="true"`, and include
   an sr-only suffix `no times available`.
3. One tab stop on that day's times (arrow keys move among slots, Home
   and End jump to first and last). Enter or Space on a day moves focus
   to the first slot. Enter or Space on a slot opens **Your details**
   and moves focus to that heading. **Skip to your details** is the
   first tab stop on that step.
4. **Change time**, then name, email, notes, **Confirm meeting**.
   **Change time** returns focus to **Pick a time**.
5. After confirm, `/meet/confirmed/:id` focuses **You're meeting with
   {host}**. Unknown, cancelled, and load-error states focus their
   headings.
6. A 409 conflict focuses the alert. Slot-load retry focuses **Pick a
   time**. Jump to next available day does the same.
7. Cancel (`/meet/cancel/:id`) focuses its heading on load and after
   each state change. Tab then reaches the optional reason box, then
   **Cancel this meeting**.
8. Reschedule (`/meet/reschedule/:id`) focuses **Reschedule your meeting
   with {host}** on load and after each state change. Tab then reaches
   the picker (same month grid and slot list as the public page), then
   **Confirm**. A 409 conflict focuses the alert. Missing or invalid
   token focuses the not-found heading.

The month grid stays in the DOM ahead of the slot list. The skip link
exists so keyboard users are not forced through every day cell before
times (and, on details, before the form).

### Escape

Escape peels one layer. OverlayPanel (timezone picker, discard confirm)
holds the app lock first.

- **Your details:** Escape is **Change time**. Focus returns to **Pick a
  time**.
- **Timezone overlay:** Escape closes the overlay and leaves the current
  step (picker or details) in place.
- **Slot list:** Escape moves focus to the selected day. It does not
  change the URL.
- **Month grid:** Escape is a no-op. It does not leave `/meet/:slug`.
- **Confirmation** (`/meet/confirmed/:id`): Escape returns to
  `/meet/:bookingSlug` and focuses **Meet with {host}**. Unknown,
  cancelled, and load-error states have no slug path and stay put.
- **Edit details:** Escape returns to confirmation without PATCHing.
- **Cancel confirm** (`/meet/cancel/:id`): Escape returns to
  `/meet/confirmed/:id` with the same `?token=` and does not POST.
  In-flight cancel does not navigate or abort.

### Outcome

On confirm, Compass creates a timed event on the host's destination
calendar, invites the guest, and adds a conference link when the
destination supports one (Google Meet, Microsoft Teams, or none). When the
host set a **Location**, the event carries it as its location and gets no
video link. The
Google insert request includes `conferenceDataVersion: 1` so Meet is
actually minted on the event. The provider emails the invite. Compass
shows a confirmation screen with the booked time (guest timezone) and
names that conference kind. Once the provider has added the video link to
the event, the confirmation shows **Join meeting**. Google adds Meet a few
seconds after insert, so a fresh confirmation re-reads the reservation
every 3 seconds, at most 10 times, until `meetLink` arrives; the invite
email carries the link either way. Cancel and edit-details are present when the
permalink carries `?token=`. Reschedule links stay history state only.

**Event title:** `{Guest name} and {Host name}`.

**Event description:** guest notes (when present), then HTML anchors
`Cancel | Reschedule` pointing at `/meet/cancel/:id?token=` and
`/meet/reschedule/:id?token=` (same format the description editor saves).
Guests cannot add other attendees, so those links are safe in the
description every invitee sees.

**Host actions in the event form:** when the description contains both
booking anchors, the actions row shows **Cancel meeting** (`Mod+Shift+X`,
press twice to confirm) and **Reschedule** (`Mod+Shift+E`, opens the guest
reschedule page in a new tab). `Mod+click` opens links inside the
description while editing.

### RSVP-aware grid cards

Grid cards resolve guest RSVP chrome once per event in
`resolveGridEventCardChrome`: any guest still `needsAction` keeps the dashed
outline and 0.7 opacity with an **Awaiting reply:** name prefix; any
`tentative` adds a dashed outline and **Tentative:** prefix; when every guest
declined, opacity 0.5 and **Declined:** prefix; otherwise the card looks
unchanged. This complements the host RSVP toast above when the host was
offline during the reply.

## Host inputs

One booking-page record per user.

| Input                     | v1 rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Duration                  | `15` / `20` / `30` / `45` / `60` / `90` / `120` minutes. Default `30`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Destination calendar      | Writable calendar (`canWriteEvents`) on a healthy connection. Receives the created event.                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Blocking calendars        | Calendars whose busy intervals occupy slots. Any calendar the host can read availability for, including `freeBusyReader`. Default: every imported calendar on the destination account.                                                                                                                                                                                                                                                                                                                                                                              |
| General availability      | Weekly intervals in the **host booking timezone**. Empty weekday = unavailable. Default Mon-Fri 09:00-17:00 as one block per weekday on the per-day list. Turning on requires at least one window (`AVAILABILITY_REQUIRED`). Default timezone: the timezone currently in the host's calendar view when they first enable booking, not UTC. An unconfigured admin GET uses the host's primary calendar timezone.                                                                                                                                                     |
| Scheduling window         | Minimum notice default **4 hours**, capped at **1440 hours** (the 60-day horizon in hours). Maximum horizon default **60 days**. The 60-day cap matches Sync's busy-query bound (`BUSY_QUERY_MAX_WINDOW_MS` in `packages/core/src/types/sync/availability.contracts.ts`).                                                                                                                                                                                                                                                                                           |
| Buffer between meetings   | `meetingBufferMinutes`: `0` / `5` / `10` / `15` / `30`. Default `0`. Kept free on both sides of every busy interval, Compass bookings included.                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Max meetings per day      | `dailyBookingLimit`: `1` to `10`, or `null` for no limit (default). Counts confirmed Compass bookings per host-local day; a day at the limit offers no slots.                                                                                                                                                                                                                                                                                                                                                                                                       |
| Time off                  | `timeOff`: up to 20 date ranges (`start`, `end`, inclusive) in the host booking timezone. Default none. No slot is offered or booked on those days. Ranges that already ended drop off when the host edits the list.                                                                                                                                                                                                                                                                                                                                                |
| Location                  | `meetingLocation`: optional, up to 200 characters (an address, a phone number). Blank means none. When set, meetings skip the video link; the location shows on the public page (`Where: …`), the confirmation, the calendar event's location, and the guest reminder email. Changing it updates the page and confirmation at once; existing events pick it up on their next Edit details.                                                                                                                                                                          |
| Question for guests       | `guestQuestion`: optional, up to 120 characters. Blank means none. Replaces the **Notes** label on the guest form, confirmation, and Edit details; the answer is stored and delivered as `notes`.                                                                                                                                                                                                                                                                                                                                                                   |
| More questions for guests | `meetingTypes[].questions`: up to 5 per meeting type. Each has a `label` (up to 120 characters), a `kind` (`short` up to 200 characters, `long` up to 2000, or `choice` with 2 to 10 `options`), and `required`. The guest form shows them above notes. Answers are checked on the server and saved on the reservation as `answers` (the question wording at booking time plus the answer). Only the host sees them: in the calendar event description, the host booking email, and the upcoming list on the meeting page. Guests cannot change them after booking. |
| After booking link        | `afterBookingUrl`: optional `https://` link, up to 500 characters (an intake form, a payment link). Blank means none. The confirmation shows `{host} has one more step for you.` with a **Continue** button that opens the link in a new tab with `rel="noopener noreferrer"`, so the `?token=` permalink never reaches that site.                                                                                                                                                                                                                                  |
| Guest emails              | `guestEmails`: default `false`. When on, Compass emails guests a thank-you afterward (see Booking emails).                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

**Slot grid:** starts in the host timezone step by the meeting length,
capped at 30 minutes (15-minute meetings every 15 minutes, longer ones on
the hour and half hour), filtered so a slot of `duration` fits inside an availability interval after busy blocks
(each widened by the buffer). Back-to-back meetings are allowed when the
buffer is `0`.

Older pages may still store `bufferMinutes` or `maxBookingsPerDay` from a
removed earlier version. Those keys are ignored; the live settings use new
names so a forgotten value never comes back into effect.

### Host Settings controls

The Settings **Meeting** page is keyboard-first. It is split into a
status header, an Essentials group, and a collapsed **More options**
group. Hours are a per-day list: a checkbox, short label, Start and
End menus, and an action cell. Settings is anchored to
the top of the viewport and grows downward; More options animates
open over about 200 ms, and reduced motion disables the animation.
The dialog panel is a compositor layer at mount. An inner wrapper
scrolls, so the first wheel tick does not re-rasterize the backdrop.

- **Status:** a **Meeting page** switch reflects whether the page is
  live. When on, it shows the meeting link with Copy and
  **Open meeting page**. When off and the page has been saved, it
  still shows the meeting link with Copy (not Open, because the public
  page answers not found) and the line "Off. Guests can use this link
  once you turn it on." When off and the host has never saved a page,
  it shows "Off. Turn it on to share your link." and "It will be at"
  plus the address. Typed-but-unsaved address edits do not change the
  copyable link until Save.
  Once a page has been saved, a broken calendar connection does not
  hide the switch or the link. A status banner above the header says
  what is wrong: reconnect (`Guests can't book right now.` plus the
  reconnect sentence and a **Reconnect Google Calendar** button, or
  the matching label for another provider), importing (`Your calendar
is still importing. Guests can book once it finishes.` with no
  button), or not connected (`Connect a calendar to turn your page
back on.` with the connect buttons). The first-run connect prompt
  is only for a host who has no saved page.
  When the page is live, a **Host status** line under the link reports
  whether guests can book right now. It uses the same readiness probe
  as guest slots (`GET /api/booking/page/status`). If they cannot, the
  line is `Guests can't book right now:` plus the reason and the fix:
  reconnect for `actionRequired` / `disconnected`; importing and delayed
  copy for those connection states; calendar name plus catch-up or
  remove-from-blocking copy for `stale` / `neverSynced` / `notImported`;
  the existing paid-subscription sentence for billing. The Settings
  nav **Meeting** button shows a warning dot and sr-only
  `needs attention` while the page is live and not bookable.
- **Essentials:** duration and weekly hours. These fit without scrolling
  at 1440x900.
- **More options:** an uncontrolled native `<details>` that starts
  collapsed. It holds page address (the slug rule appears only as an
  error; "Links using your old address will keep working." when the
  slug changes), destination calendar, meeting timezone, blocking
  calendars, minimum notice, maximum horizon, buffer between meetings,
  max meetings per day, location, question for guests, and the guest emails
  checkbox. Jumping to a field
  inside it, or an invalid field in the group, opens it. Do not
  control the `open` prop from React: the jump-key code opens the
  element imperatively.
- **First run:** before any draft exists, Meeting settings open a guided
  setup wizard: one question per screen with "Step N of M", a title, one
  sentence, and **Continue** (Mod+Enter). Steps are address, weekly hours,
  duration, destination calendar (hidden only when exactly one writable
  calendar exists; with zero writable calendars the destination step shows
  "Connect a calendar you can write to before going live." and connect
  buttons, **Continue** stays disabled, and go live is unreachable until a
  writable calendar exists), then go live. Every step after the first shows
  a **Back** button (Esc) beside **Continue** (Mod+Enter); the shortcuts sit
  on the buttons, there is no separate hint row. Plain Enter also continues
  from the address input or the Continue button; Esc goes back one step (on
  step 1 it closes Settings). When the address step fails with
  "That address is already taken. Try another.", focus moves to the address
  field. Address **Continue** saves a disabled draft so the slug is reserved.
  **Turn on and copy link** on the last step saves with `enabled: true`,
  copies the link, and then shows the full form with the switch focused.
- **Discovery:** a signed-in host whose page is not live sees a sidebar
  card, **Skip the back & forth**, under the calendar list. **Set
  up meeting page** opens Settings on the Meeting tab. **Dismiss** hides
  the card on that browser. Turning the page on hides it everywhere. The
  card does not show on mobile or while the first-event prompt is still
  pending.
- **Timezone** uses the same searchable combobox as the second-timezone picker. The
  trigger is one tab stop and still renders a stored non-canonical alias.
  It lives under More options on the configured form. The setup wizard
  hours step shows a muted line with the city and abbreviation. The
  go-live summary lists a **Timezone** row with the same label.
- **Weekly hours** are a list of the seven ISO weekdays, Monday first.
  Each line is a checkbox named with the full weekday, the short label,
  a Start menu, the word "to", an End menu, and one action cell. Menus
  step by 15 minutes with 12-hour labels (`9:00 AM`). An unchecked day
  shows only the checkbox and label and keeps the same line height and
  column widths. Extra lines under a day align with the first line's
  Start and End menus.
  The default is Monday to Friday, 9:00 AM to 5:00 PM. **Add hours to
  Monday** on a day's first line adds a second block under that day;
  each extra line's action cell removes that block. Start and End
  options are bounded by neighbouring blocks so an overlap cannot be
  produced. A newly added line eases in; reduced motion disables that.
- **Jump:** hold Mod to see sidebar digits `1/2/3` and Enter on Save
  (or Continue). Meeting fields, legends, summaries, and the Copy
  button have no shortcut chips. Sidebar digits above `3` and letter
  chords do nothing on Meeting settings. Save stays Mod+Enter. Save-error focus
  still uses
  `data-booking-field` and does not click, so focusing a checkbox does
  not toggle it. Before focusing, the helper opens any ancestor
  `<details>`. The Settings nav shows one hint, **Hold Mod to see
  shortcuts.**, while chips are hidden.
- **Turn on / Save:** going live is one click on the Meeting page
  switch, which saves immediately with the current form. The save bar
  has one primary **Save changes** (Mod+Enter) that keeps the current
  on or off state. Validation and server errors render beside the save
  bar and focus the offending field. A failed enable leaves the switch
  off.
- **Toasts:** turning on copies the link (`Your meeting page is live.
Link copied.`, or `Live. Use Copy to share your link.` if the
  clipboard fails). Save changes while on copies the link, or
  `Saved. Use Copy to share your link.` if the clipboard fails. Turn
  off says `Meeting page turned off.` Save changes while off says
  `Saved. Turn on your meeting page to share the link.` Safari can
  drop a copy that follows the save round trip; the Copy button stays.
- **Open meeting page** sits next to Copy and opens the public URL in a
  new tab. There is no authenticated preview iframe.
- **Discard:** Escape on a dirty Booking form opens **Discard unsaved
  changes?** instead of closing Settings. Cancel (Escape) keeps the
  edits. **Discard** (Shift+Escape or Mod+Enter) closes Settings without
  saving.

## Booking emails

Compass sends separate reminders to the host and guest regardless of calendar provider, even if the host turns off the public page after a booking. When a meeting is booked more than a day out, both reminders go out 24 hours before it starts. For meetings booked closer in, both reminders go out an hour before. If a booking is less than an hour away, the invite is the immediate heads-up.

Each reminder shows the time in the recipient's time zone, gives the video link or location when available, and links directly to reschedule and cancel. Rescheduled bookings get reminders for the new time; canceled bookings and expired reminders are not sent.

New calendar invitations end with “Booked with Compass Meetings. Make your own free booking page”, linking to the `/meet` landing. Guest pages (booking, confirmation, cancel, reschedule, and the embed) show the same invitation in their footer: a small pixel pirate, “Made with Compass Meetings.” (“Booked with Compass Meetings.” on the confirmation) and a **Make your own free booking page** link to `/meet?utm_source=compass_meet&utm_medium=booking_page&utm_campaign=booked_with&utm_content=<page>`. The `/meet` landing passes those UTM params on to its setup links. Clicks send `booking_footer_clicked` with `surface` (`booking`, `confirmation`, `cancel`, `reschedule`, `other`) and `embedded`.

Paid hosts can remove the line from invitations and guest pages in Meeting Settings without changing their reminders or management links. The public page and reservation responses carry `showAttribution: false` for them, and guests then see no footer. The owner viewing their own page still gets **Back to your calendar**.

**Send guests a thank-you email after the meeting** is still optional. This queues a follow-up an hour after the meeting with a link to book again. It is skipped when the booking page is off.

## One-time links

**Copy one-time link** in Settings > Meeting (shown once the page has a
saved address) mints `/meet/:slug?once=<token>` and copies it. Each click
makes a new link. A one-time link opens the page even while it is off, and
the first booking through it uses it up; after that the page answers
"This link was already used". The guest flow keeps `?once=` in the URL
and sends it with the page, slots, and booking requests.

A one-time link can also carry **offered times** (`windows`, up to 20),
made by Share availability in the calendar (see
[Share Availability](./share-availability.md)). Those times replace the
page's weekly hours, time off and daily limit for that link; busy calendars,
buffer and minimum notice still apply, and booking re-checks the slot
against them. The link opens on the first offered day (`?month=&date=`), and
the page reads "Pick one of the times {host} offered." (`offeredTimes` on
the public page response).

Only a hash of each token is stored, on the page record
(`oneTimeLinks`, newest 50 kept). Cancel, edit, and reschedule work from
the booking's own links as usual. Two guests booking through the same link
in the same second can both succeed; a link is meant for one person.

## Website button and inline embed

Both are in Settings > Meeting behind **Add to your website** (a toggle
next to Copy one-time link), shown while the page is live, on every plan.

**Copy website button** copies a small HTML snippet: a "Book a time" link
styled with inline CSS that opens the meeting page in a new tab. Hosts
paste it into a site builder's HTML or embed block.

**Copy inline embed** copies a plain iframe of the meeting page
(`<iframe src="<booking URL>" title="Book a time" style="width:100%;min-height:720px;border:0" loading="lazy">`),
no script. The page shows inline on the host's site and guests book
without leaving it.

Framing: the booking-web server (`self-host/serve-web.ts`) sends
`Content-Security-Policy: frame-ancestors *` and no `X-Frame-Options` on
the host's page (`/meet/<slug>`) and the confirmation page
(`/meet/confirmed/<id>`), so any site can frame them
(`isFrameableGuestBookingPath` in `apps/calendar-web/guest-meet-static-path.ts`).
Everything else keeps `X-Frame-Options: SAMEORIGIN`: the `/meet` landing,
cancel and reschedule pages, static assets, and the calendar app. Caddy
adds no framing headers. The API's own headers do not matter here: the
framed page calls it with `fetch`.

Inside a frame (`window.self !== window.top`) the page tightens its top and
bottom spacing and keeps its single inner scroll. Links that leave the
booking flow open in a new tab: the "Make your own free booking page" footer
link, cancel and reschedule on the confirmation, and
the `/meet` link on not-found pages. `booking_page_viewed` carries
`embedded: true` for framed views. A signed-in host viewing their page
inside a frame on another site usually sees the guest view: browsers do
not send Compass session cookies to a third-party frame.

## Branding

Under **Your brand** in Meeting settings, a host with a saved page can pick
an accent color and upload a logo or photo. Both save on their own, apart
from the settings form, and show on the guest booking page, the
confirmation, cancel and reschedule pages, and the website embed. The
"Make your own free booking page" footer link stays unless a paid host removed it.

- The color drives buttons, selected days, borders and links. When it reads
  below 4.5:1 on the guest's background (light or dark theme), guests see a
  deeper or lighter shade of the same hue, and button text is black or white,
  whichever reads better. Settings say so when the light theme needs a
  deeper shade.
- The browser shrinks the upload to a small PNG or WebP (256px on the long
  side) before saving, so SVG and GIF uploads are stored as raster. The
  server stores it on the booking page as a data URL and accepts PNG, JPEG
  and WebP only, up to 120,000 characters.
- `GET` and `PUT /api/booking/page/branding` (session) read and replace
  `{ accentColor, logo }`; `null` means the Compass default. `PUT` is `404`
  until the host has saved a page. Public page and reservation responses
  carry `branding` only when the host set something.

## Import from Calendly

**Import from Calendly** in Settings > Meeting (signed-in hosts) asks for a
Calendly personal access token (Calendly: Integrations, then API and
webhooks). `POST /api/booking/page/import/calendly` uses it for three reads
(`/users/me`, the user's active event types, their availability schedules)
and returns a draft. The token is never stored or logged. Nothing is saved:
the draft fills the form and the host saves as usual. The
`calendly_import_completed` analytics event counts a draft filled, not a
saved setup or a completed switch.

- Meeting types: the first three active one-on-one event types in Calendly's
  order (name cut to 40 characters, length rounded to the closest Compass
  length). Group, round robin and one-off types are listed as not imported.
  Imported types reuse the form's type ids in order, so `?type=` links keep
  working.
- Weekly hours and time zone from the default availability schedule. Date
  overrides are not copied; overlapping blocks are merged. Add days off in
  Time off and review date-specific or per-type hours before replacing an
  existing scheduling link. In the signed-out booking page, verify that a
  blocked date shows no slots before sharing the link.
- Buffer: the largest before or after buffer, rounded up to a Compass
  buffer (30 minutes at most).
- Location and guest question from the first type: an address or a phone
  number guests call, and the first enabled free-text question.

Types and hours replace the form's; the rest fills in only when Calendly
has a value. A rejected token answers `INVALID_INPUT`; Calendly unreachable
answers `IMPORT_UNAVAILABLE` (502). If the availability read fails, the
import still brings the types.

## Meeting types

A page offers one to three meeting types on every plan, Meetings Free included
(`meetingTypes`: `id`, `label`,
`durationMinutes` of 15, 20, 30, 45, 60, 90 or 120). `durationMinutes` stays on the page
and always mirrors type #1. Pages saved before meeting types derive one
`default` type named `<n> min meeting` at read time; a PUT without
`meetingTypes` (older clients) keeps the stored types and moves type #1 to
the new duration. Slots, booking and reservations carry the type id;
reservations snapshot `meetingTypeId` and `meetingTypeLabel`, and confirmed
reservations block their real interval. Unknown or missing ids fall back to
type #1. `bun run cli backfill-meeting-types` (dry-run, `--apply` to write)
stores the derived type in Mongo; it is optional because reads already
derive it.

Settings > Meeting lists the types as rows (name, duration, remove). T adds
a type and focuses its name; the "Add type" button stays in place but hides
at three. On a focused row, Enter edits its name; Enter or Escape in the name
returns to the row. Delete removes the row only when the row itself has
focus, never while typing in its name, and the last type cannot be removed.
Keycaps under the list follow focus (row vs name). Saving
still goes through the save bar (Mod+Enter). An empty name blocks the save
with "Name each meeting type." The setup wizard only sets type #1.

With two or more types, each row has **Hide from page** (`hidden: true` on
the type). A hidden type is left off the public picker but its own
`?type=<id>` link (Copy link) still books it, and that link shows only the
hidden type. It is unlisted, not secret: the id is still in the public page
response. At least one type stays visible: the checkbox is disabled on the
last visible type, the contract rejects a list with every type hidden, and
removing the last visible type shows the first remaining one. An untyped
link books the first visible type.

The public page shows "Pick a meeting" above the calendar only when it has
two or more types; one-type pages look unchanged. Keys 1, 2 and 3 pick a
type (not while typing). `?type=<id>` opens that type and an unknown id
falls back to type #1; picking type #1 drops the param. Picking a type
clears the chosen slot, and times reload in place without moving the
layout. Slot requests for type #1 send no `meetingTypeId` (same cache key
as before); a reservation always sends the chosen `meetingTypeId`, type #1
included. Reschedule keeps the meeting's own length.

## Busy occupancy

Occupancy is RSVP-strict. Sync still returns facts only; Booking
decides whether a busy interval occupies a slot
(`packages/core/src/booking/occupies-booking-slot.ts`).

- Occupied = an occurrence with `busy: true` and `cancelled: false`,
  **and** the host is the organizer **or** has accepted.
- `needsAction`, declined, and tentative invites do not occupy.
- Transparent / free events do not block. Cancelled occurrences stay
  excluded.
- Legacy busy intervals with no occupancy facts still occupy (fail
  closed to the older busy-only behavior).
- Confirm **fail-closed**: if Sync returns `bookable: false` (stale,
  unhealthy, or incomplete), the slot is not offered and confirm is
  rejected (`409`). See
  [Product Suite Boundaries](../architecture/product-suite-boundaries.md).
  A connection that is `catchingUp` (queued read work such as a routine
  calendar-list re-listing, with stored data still queryable) counts as
  healthy here and does not block an active, writable destination.
  Stale or missing calendars still fail closed.
- **Cursor-expiry hold-off freshness:** when Sync is holding off
  incremental pulls on a calendar because its watch cursor keeps expiring
  (`cursorExpiredBackoffUntil`), booking treats the resource as fresh for
  the hold-off window plus a short reconcile grace. Sync chose not to poll,
  so the last completed repair stays authoritative; the grace covers the
  sweep lap after hold-off expiry. The rule keys on the hold-off timestamp,
  not watch support, so unwatchable Apple CalDAV calendars still use the
  normal 30-minute `maxAgeMs` gate.
- The public busy wire never includes titles, attendees, or emails.
  Optional facts are `hostIsOrganizer` and `hostResponseStatus` only.

## Guest cancel and edit details

- Confirmation page includes a tokenized cancel URL when `?token=` is on
  the permalink (just-confirmed navigation writes it there). The event
  description always carries cancel and reschedule URLs. A permalink
  without the token does not invent a cancel path.
- Cancel has one optional free-text **Reason for canceling** (up to 500
  characters). It is stored on the reservation as `cancelReason` and shown
  as a `Reason:` line in the host's cancel alert email.
- **Edit details** uses the same token. Name and notes only; email is not
  on the form and is not accepted on PATCH. **Save details** PATCHes
  `{token, name?, notes?}` and rewrites the Google event title and
  description. **Back** or Escape returns to confirmation without saving.
- Token is unguessable and stored hashed on the reservation as
  `cancelTokenHash`. It stays valid until `slotEnd` and then returns
  the same generic not-found as an unknown token.
- Create and cancel persist a booking-owned operation with a stable
  calendar event id before the provider call. Retrying the same guest
  intent reuses that identity. A bounded recovery job finishes in-flight
  work after a lost response, restart, or expired guest token.
- Cancel marks the reservation `cancelling` first so a crash after the
  provider delete cannot leave a confirmed row occupying the slot, then
  deletes the calendar event (host as organizer, `invitation: "all"`).
  `cancelling` is not a finished cancel: reload keeps retrying until the
  event is gone, then the reservation is `cancelled`. A failed delete
  still frees the slot; retry deletes while `calendarEventId` remains.
  Idempotent: a second cancel after a successful delete is a no-op.
  Failed create compensation is the same operation record, not log-only.
- Expired / unknown tokens return a generic not-found page, not a
  leak of whether the booking existed.
- When the host deletes the booked calendar event in Compass (single
  event, scope `this`), the linked reservation is cancelled and its slot
  is freed. Deletes made directly in Google Calendar are not observed.

## Guest reschedule

Guest-only. Hosts keep editing or deleting the calendar event in Compass.
A signed-in host who opens their own `/meet/:slug` page also sees their
upcoming bookings there and can cancel one.

- Reuses `cancelTokenHash` / `?token=`. No second secret.
- Confirmation shows a **Meeting actions** group with **Cancel this
  meeting** and **Reschedule this meeting** as links only, when those
  URLs exist. There are no copy-link buttons. Cold permalink has
  neither reschedule secret. Cancel and edit use `?token=` on the
  confirmation URL (see Guest cancel and edit details).
- `/meet/reschedule/:id?token=` reuses the public month/slot picker. Do
  not re-collect name, email, or notes. Confirm pins `durationMinutes`
  from the meeting type the guest saw: a mismatch is `409`. Reschedule
  keeps the reservation's own length (older clients may still send the
  page duration); any other duration is `409`.
- In-place Google PATCH of the existing event: same `calendarEventId`,
  same Meet URL, same attendees. `invitation: "all"`,
  `attendeesEdit: "preserve"`. The provider emails the guest the update.
- While choosing a new time, this reservation must not occupy slots.
  Other overlapping host events still occupy. The tokenized slots list
  excludes the reservation's current start (same-slot POST reschedule stays
  idempotent). Tokenized slots: `GET /api/booking/reservations/:id/slots`.
- Status stays `confirmed`; mutate `slotStart` / `slotEnd`. Same slot is
  an idempotent success (no second Google write). Cancelled or bad token
  → same generic not-found as cancel. New slot re-check uses
  `purpose: "booking_confirmation"`; race → `409`.

## Architecture

Stay in this monorepo. Booking owns rules and reservations. Calendar and
Sync own events and busy. No Booking microservice in v1.

```mermaid
flowchart LR
  guest[Guest browser]
  host[Host browser]
  bookingWeb[booking-web]
  calendarWeb[calendar-web]
  caddy[Edge Caddy]
  api[Backend API monolith]
  booking[Booking module]
  calendar[Calendar app interface]
  sync[Sync service]

  guest -->|"https://…/meet/:slug"| caddy
  caddy -->|"/meet/*"| bookingWeb
  caddy -->|"other paths"| calendarWeb
  bookingWeb -->|"/api/booking/*"| api
  host -->|"Settings, calendar"| calendarWeb
  calendarWeb -->|authenticated API| api
  api --> booking
  booking -->|"getAvailability / createEvent / updateEvent / deleteEvent"| calendar
  calendar --> sync
```

- **Contracts:** Zod in `packages/core` (`@core/types/booking.*.ts`).
  Domain entrypoints (`@compass/contracts/booking`) wait until the
  AGENTS.md contract-placement rule actually changes.
- **Persistence:** Booking-owned Mongo collections (page config,
  reservations). Calendar collections stay Calendar/Sync-owned.
  Cross-domain references are stable ids only.
- **Web (guest):** `apps/booking-web` is a separate static SPA container.
  Full deploys (`Deploy staging`, `Deploy production`) build and start it
  with the `booking` profile; `Deploy staging booking-web` (`./compass
update-booking-web`) is the staging-only fast path. On shared Compass
  Cloud and self-host stacks it listens on `bookingWeb.port` (default
  `9081`; `9082` on production) behind Caddy's `/meet/*` path matcher. Local dev: `bun run dev:booking-web` on port `9081`;
  `bun run dev:web` redirects guest `/meet` and `/book` to that origin.
- **Web (host):** Meeting Settings and host booking funnels stay in
  `apps/calendar-web` (calendar-web). They use the authenticated layout and
  `apps/calendar-web/src/api/booking.api.ts`; they do not boot the guest SPA.
- Native iOS/desktop later call the same Booking HTTP contracts. They do
  not import web views.
- Confirm path: compute slots from availability + busy; on submit,
  re-query Sync with `purpose: "booking_confirmation"`, then
  `Calendar.createEvent` with the guest as attendee, `invitation: "all"`,
  `createConference: true` when the destination conference is not
  `none`, and `guestsCanInviteOthers: false` on every create.
  A race on the same slot: the second confirm fails; no double event.
  Reschedule re-queries the same way, PATCHes the existing event
  (`invitation: "all"`, `attendeesEdit: "preserve"`), and keeps
  `calendarEventId`.

Public API must be rate-limited (IP + slug), never leak event titles or
attendees (busy intervals only), and must not require a SuperTokens
session.

## HTTP sketch (normative)

Unauthenticated:

- `GET /api/booking/pages/:slug?oneTimeToken=` — public page (host display name,
  duration, timezone, enabled). `404` when missing or disabled, unless
  `oneTimeToken` names an unused one-time link of that page; `410
ONE_TIME_LINK_USED` when it names a used one. A host who cannot write is `409` with
  `This page is not accepting meetings.` (no billing, plan, or payment
  wording).
- `GET /api/booking/pages/:slug/slots?start=&end=&timeZone=&meetingTypeId=&oneTimeToken=` — bookable
  instants for that window, computed in the **host** timezone. `timeZone`
  is required (guest rendering and logs) and does not change the slot
  set. The guest UI requests **one month at a time** (plus prefetch of
  adjacent months). Window must be within the 60-day horizon. A host who
  cannot write is `{ slots: [], bookable: false }`.
- `POST /api/booking/pages/:slug/reservations` — `{slotStart, guestName,
guestEmail, notes?, guestTimeZone, durationMinutes, meetingTypeId?,
oneTimeToken?}`. A successful booking uses up the one-time link.
  `durationMinutes` must match the chosen meeting type (type #1 when
  `meetingTypeId` is missing or unknown). Mismatch is `409` with no Google event. Re-checks
  billing and busy, then creates. A host who cannot write is the same
  `409` as GET page and submits no create command.
- `GET /api/booking/reservations/:id` — public confirmation payload
  (`slotStart`, `guestTimeZone`, `durationMinutes`, `hostDisplayName`,
  `status`, `bookingSlug`, `guestName`, `notes`, `guestQuestion`,
  `meetingLocation`, `meetLink`). `meetLink` is read from the destination event and is
  `null` until the provider has added one. `404` when missing. No
  guest email or cancel token.
- `PATCH /api/booking/reservations/:id` — `{token, name?, notes?}`. Verify
  token. Updates the reservation and rewrites the calendar event title and
  description. Guest email is not accepted. `404` when missing, cancelled, or
  the token is invalid.
- `POST /api/booking/reservations/:id/cancel` — `{token, reason?}`.
- `GET /api/booking/reservations/:id/slots?token=&start=&end=&timeZone=`
  — bookable instants excluding this reservation from occupancy and
  omitting its current start from the returned list.
  Same window rules as the public page slots endpoint.
- `POST /api/booking/reservations/:id/reschedule` — `{token, slotStart,
guestTimeZone, durationMinutes}`. `durationMinutes` must match the
  reservation's booked length (the page duration is also accepted from
  older clients). In-place calendar PATCH. Same slot is an
  idempotent success. Create response includes `rescheduleUrl`.

Authenticated (host session + writable billing, same as event writes):

- `GET /api/booking/page` — host page, including slug and copyable URL.
- `GET /api/booking/page/status` — whether guests can book right now.
  `{ bookable, reasons }` from the same readiness probe guest slots use.
  A disabled page, or no record, answers `{ bookable: true, reasons: [] }`.
- `POST /api/booking/page/import/calendly`: `{ token }`, returns a Meeting page
  draft from the host's Calendly account. Saves nothing.
- `POST /api/booking/page/one-time-links` — body `{ windows? }` (offered times), returns `{ url }`: a new one-time link
  for a page with a saved address.
- `PUT /api/booking/page` — replace settings. Accepts optional `slug`.
  Allocates slug on first enable when none is stored. `409` with
  `SLUG_TAKEN` when the requested address belongs to another host.
- `POST /api/booking/page/new-meetings/claim` — read unclaimed guest
  actions (`lastGuestActionAt` after the host notice cursor), then
  advance `hostNoticedAt` (and the last claimed reservation id) only
  through that set. Returns `{ count, latest }` where `latest.kind` is
  `booked`, `cancelled`, or `rescheduled`. `{ count: 0, latest: null }`
  when there is no page, it is off, or another claim already reported
  the same rows. Concurrent claims do not double-report. A failed read
  does not move the watermark.
- Enabling without a healthy calendar connection is a typed `403`
  (`CALENDAR_NOT_CONNECTED`; `CALENDAR_NOT_CONNECTED` remains an alias).
- Enabling with zero weekly hours is a typed `400` (`AVAILABILITY_REQUIRED`).

## Not supported

- More than three meeting types, or durations other than 15, 20, 30, 45,
  60, 90 and 120 minutes
- Date overrides (custom hours on one date), a custom welcome message, and
  extra guests (removed on purpose in Booking v1.8 to keep the page simple).
  Whole days off are supported as time off.
- More than five extra questions per meeting type, file uploads, or
  questions that change based on an earlier answer
- More than one location, a guest-chosen location, or a location per
  meeting type (one free-text location for the whole page)
- Paid booking
- Team pages and round-robin
- SMS to guests, or custom guest email text and timing
- `guestsCanModify`
- Standalone booking brand or domain (guest `/meet` SPA already ships in
  `apps/booking-web` on shared infra)
- Production billing packaging specific to booking (uses the existing
  calendar write gate)

## Implementation

### Implementation map

| Area                         | Path                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shared contracts             | `packages/core/src/types/booking.contracts.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Slot engine                  | `packages/core/src/booking/compute-booking-slots.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Occupancy policy             | `packages/core/src/booking/occupies-booking-slot.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Backend admin API            | `packages/backend/src/booking/controllers/booking.controller.ts`, `services/booking-page.service.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Backend public API           | `packages/backend/src/booking/booking.routes.config.ts`, `services/public-booking.service.ts`, `services/booking-readiness.ts`                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Reservations + cancel tokens | `packages/backend/src/booking/booking-reservation.repository.ts`, `booking-cancel-token.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Booking operations           | `packages/backend/src/booking/booking-operation.repository.ts`, `booking-operation.record.ts`, `booking-lifecycle.analytics.ts`                                                                                                                                                                                                                                                                                                                                                                                                                |
| Calendar application port    | `packages/backend/src/booking/services/calendar-booking.port.ts` (`updateBookingEvent`), `services/calendar-booking.service.ts`                                                                                                                                                                                                                                                                                                                                                                                                                |
| Sync busy occupancy          | `packages/sync/src/domain/occurrence-projection.ts`, `busy-query.service.ts`, `booking-occupancy-facts.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Host Settings UI             | `apps/calendar-web/src/booking/BookingSettingsSection.tsx`, `apps/calendar-web/src/booking/setup/`, `BookingStatusHeader.tsx`, `BookingConnectionBanner.tsx`, `BookingBookabilityNotice.tsx`, `BookingMoreOptions.tsx`, `BookingSaveBar.tsx`, `BookingAddressField.tsx`, `BookingMeetingLinkField.tsx`, `BookingBlockingCalendarsField.tsx`, `BookingWeeklyHoursEditor.tsx`, `weekly-hours.ts`, `useNewMeetingsNotice.ts`, `apps/calendar-web/src/components/Switch/Switch.tsx`, `apps/calendar-web/src/components/Settings/SettingsModal.tsx` |
| Host booking funnels         | `apps/calendar-web/src/auth/posthog/booking-funnel.ts`, `apps/calendar-web/src/auth/posthog/track.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Guest booking funnels        | `apps/booking-web/src/telemetry/guest-booking-funnel.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Sidebar discovery            | `apps/calendar-web/src/components/Sidebar/MeetingPageNudge/`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Description flattening       | `apps/calendar-web/src/components/DescriptionEditor/plain-text-description.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Meeting landing page         | `apps/booking-web/src/landing/MeetLandingPage.tsx`, `MeetLandingLink.tsx`                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Public guest UI              | `apps/booking-web/src/booking/` (for example `PublicBookingPage.tsx`, `PublicBookingMonthGrid.tsx`, `PublicBookingConfirmedPage.tsx`, `PublicBookingCancelPage.tsx`, `PublicBookingReschedulePage.tsx`, `PublicBookingEditDetailsForm.tsx`)                                                                                                                                                                                                                                                                                                    |
| Guest web API client         | `apps/booking-web/src/api/public-booking.api.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Host web API client          | `apps/calendar-web/src/api/booking.api.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| booking-web app              | `apps/booking-web/` (`Dockerfile`, `dev.ts`, deploy workflow)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| E2e                          | `e2e/booking/` (guest specs via `publicBookingAppUrl()` → booking-web), `e2e/booking/meet-landing.spec.ts`, `e2e/booking/booking-reschedule-current-slot.spec.ts`, `e2e/booking/booking-event-form-actions.spec.ts`, `e2e/accessibility/booking-a11y.spec.ts`, `e2e/booking/calendar-web-guest-meet.spec.ts` (calendar-web must not serve guest `/meet`)                                                                                                                                                                                       |
| Acceptance                   | `docs/acceptance/booking.md`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |

### Analytics

PostHog product events for the host nothing-to-live funnel and the guest
page-to-confirm funnel. No guest name, email, notes, reservation id, slug,
raw URL, or capability token. Autocapture, session replay, and exception
capture are **dropped** on public `/meet/*` and `/book/*` routes because
those payloads embed DOM text, hrefs, and messages that cannot be rewritten
onto the allowlist. `$pageview` / `$pageleave` / `$web_vitals` and the
named events below still send, after `filterPosthogBookingTelemetry`
rewrites URLs to route categories (`meet_landing`, `meet_page`,
`meet_confirmed`, `meet_cancel`, `meet_reschedule`, and the legacy `book_*`
equivalents).

The rewrite lives in `packages/core/src/booking/booking-telemetry.ts` and
is also applied to backend HTTP access logs, Winston messages, OTel log
attributes, PostHog exception properties, and server `capture()` payloads.
Diagnostic reservation ids stay in Mongo; they are not exported analytics.

Guests are never `identify`'d or `alias`'d. Host `useIdentifyUser` runs
only inside calendar-web. booking-web does not mount the authenticated
shell. Anonymous guest pageviews stay anonymous and do not join to a
host. Production, staging, and test traffic split on
the registered super-property `environment` (`NODE_ENV`); that is not PII.

`track()` swallows capture exceptions, so analytics failure never
interrupts booking. `booking_reservation_created` is browser-observed
confirmation after the public confirm mutation succeeds. Authoritative
server completion is the backend `booking_operation` event, emitted on
durable Mongo status transitions (not on HTTP retries of an in-flight
row). Recovery health is `booking_operation_heartbeat`, sampled every
five minutes including zeros so missing telemetry is distinct from an
idle queue. Provider connection health stays on Sync
`sync_health_snapshot` (PostHog dashboard 1905421).

Host funnel events: `apps/calendar-web/src/auth/posthog/booking-funnel.ts`.
Guest funnel events: `apps/booking-web/src/telemetry/guest-booking-funnel.ts`.
Conversion windows: host settings_opened to link_copied, 7 days; guest
page_viewed to reservation_created, 1 day.

Acquisition funnel (landing visitor to live page): `booking_landing_viewed`
→ `booking_setup_cta_clicked` (`source: landing` or `landing_bottom`) → `booking_settings_opened`
(`configured_host: false`) → `signup_started` (`source: meeting_page_setup`)
→ `booking_page_enabled`, 7 days, unique users. booking-web and calendar-web
share one origin, so the anonymous PostHog id set on `/meet` carries into `/`
and joins to the host on sign-up. This is a third population; do not fold it
into the guest funnel, which stays anonymous by design.

#### Counting

Rerenders and identical refetches do not duplicate a transition. Reload
starts a new session. Back into a wizard step counts as another
`booking_setup_step_viewed`. Completing the same wizard step twice (Back,
then Continue) counts another `booking_setup_step_completed`. Slot
identity is `slotStart`: picking a different slot after conflict counts;
Change time then confirming the same slot does not. Confirm clicks always
count (`booking_submit_attempted`); validation, conflict, unavailable,
rate-limit, and transport failures are separate `booking_submit_failed`
reasons. Month changes can emit another `booking_slots_loaded`; a refetch
of the same month and outcome does not.

Host cohorts: `configured_host` on `booking_settings_opened` and
`booking_setup_step_viewed` (snapshot at Settings mount, not after the
address draft save). First-time go-live vs later re-enable is
`booking_page_enabled.first_time`.

#### Event catalog

| Event                          | Allowlist                                                                                                                                                                                                                                    | Trigger                                                                                                                                                                 | Denominator                                                                                      |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `booking_settings_opened`      | `has_connection`, `is_live`, `is_bookable`, `configured_host`                                                                                                                                                                                | Settings > Meeting mounts after the page is known, or after the connect prompt knows the page is unconfigured. Disconnected hosts keep `is_live: false`                 | Unique hosts opening Meeting settings                                                            |
| `booking_setup_step_viewed`    | `step` (`address` \| `hours` \| `duration` \| `destination` \| `live`), `configured_host`                                                                                                                                                    | Guided wizard shows that step                                                                                                                                           | `booking_settings_opened` where `configured_host` is false                                       |
| `booking_setup_step_completed` | `step`                                                                                                                                                                                                                                       | Continue succeeds (address after draft save; hours/duration/destination after validation; live after turn-on save)                                                      | `booking_setup_step_viewed` for the same `step`                                                  |
| `booking_setup_save_succeeded` | `step` (`address` \| `live`)                                                                                                                                                                                                                 | Wizard PUT succeeds                                                                                                                                                     | `booking_setup_step_viewed` for that step                                                        |
| `booking_setup_save_failed`    | `step` (`address` \| `live`), `reason` (`validation` \| `slug_taken` \| `destination_not_writable` \| `blocking_calendar_invalid` \| `availability_required` \| `timezone_required` \| `billing_required` \| `invalid_input` \| `transport`) | Wizard PUT fails, or address Continue fails client validation                                                                                                           | `booking_setup_step_viewed` for that step                                                        |
| `booking_page_enabled`         | `first_time`                                                                                                                                                                                                                                 | Turn-on save succeeds. `first_time` is true when the page had no `bookingUrl` before this save, or the host used wizard go live                                         | `booking_settings_opened`                                                                        |
| `booking_link_copied`          | `source` (`button` \| `save`)                                                                                                                                                                                                                | Successful copy from Copy, or auto-copy after a successful turn-on / save                                                                                               | `booking_page_enabled`                                                                           |
| `booking_page_viewed`          | `duration_minutes`, `embedded` (page is inside an iframe)                                                                                                                                                                                    | Public page query succeeds with `enabled: true`, once per slug in the page instance                                                                                     | Unique anonymous guest sessions on an enabled page                                               |
| `booking_slots_loaded`         | `outcome` (`available` \| `empty` \| `unbookable` \| `error`), `duration_minutes`                                                                                                                                                            | Slots query settles for the month in view                                                                                                                               | `booking_page_viewed`                                                                            |
| `booking_slot_selected`        | `duration_minutes`, `timezone_differs`                                                                                                                                                                                                       | Guest has a `slotStart` (click or URL), once per slot identity                                                                                                          | `booking_slots_loaded` where `outcome` is `available`                                            |
| `booking_details_reached`      | `duration_minutes`, `timezone_differs`                                                                                                                                                                                                       | Details step is shown for that slot identity                                                                                                                            | `booking_slot_selected`                                                                          |
| `booking_submit_attempted`     | `duration_minutes`                                                                                                                                                                                                                           | Guest clicks Confirm meeting (including validation failures)                                                                                                            | `booking_details_reached`                                                                        |
| `booking_submit_failed`        | `reason` (`validation` \| `conflict` \| `unavailable` \| `rate_limited` \| `transport`), `duration_minutes`                                                                                                                                  | Confirm fails client validation or the mutation errors                                                                                                                  | `booking_submit_attempted`                                                                       |
| `booking_reservation_created`  | `duration_minutes`                                                                                                                                                                                                                           | Guest confirm mutation succeeds (browser-observed, not server completion)                                                                                               | `booking_submit_attempted`                                                                       |
| `booking_landing_viewed`       | (none)                                                                                                                                                                                                                                       | Bare `/meet` landing page mounts, once per page instance                                                                                                                | Unique visitors on `/meet`                                                                       |
| `booking_setup_cta_clicked`    | `source` (`landing` \| `landing_bottom` \| `footer`)                                                                                                                                                                                         | A "Set up" link to `/meetings?meetingSetup=1` is clicked: the landing hero (`landing`), bottom offer (`landing_bottom`), or shared footer on any public page (`footer`) | `booking_landing_viewed` for either landing CTA; `$pageview` with a `booking_route` for `footer` |

Do not send scheduled timestamps, IANA zone names, slugs, or guest
identifiers on these events. `timezone_differs` is true when the guest
zone is not the host page zone.

#### Server operation catalog

Owner: `packages/backend/src/booking/booking-lifecycle.analytics.ts` and
`booking-lifecycle.heartbeat.ts`. Distinct id is `compass-backend-booking`.
Capture uses `captureSafely` and is never awaited on the booking write
path. PostHog outage cannot fail a reservation; Mongo is the source of
truth. Captures that drop are not replayed.

Dedupe: emit once per durable transition (insert of a new pending row,
first `submitted`, first `lastError`, `confirmed` / `recovered`,
`failed`, `compensated`). Duplicate-key reuse of an in-flight row does
not emit `accepted` again. Claim/lease increments do not emit. A random
analytics delivery id is not sent; reservation, command, event, and
guest identifiers are forbidden.

`source: request` covers HTTP outcomes that never become an operation:
validation (`400`), conflict (`409` `SLOT_UNAVAILABLE` /
`RESERVATION_CONFLICT`), and mutation `429`. Provider, transport, and
storage failures after an operation exists use `source: operation`.

Heartbeat `retry_exhausted_count` is `status: failed` updated in the
last 24 hours. `pending_count` is current `pending` + `submitted` +
`compensating`. `oldest_pending_age_ms` is age of the oldest of those
by `createdAt`, or `null` when the queue is empty.

| Event                         | Allowlist                                                                                                                                                                                                                                                                                                                                                                                                                        | Trigger                                                              | Denominator                                                                                                                                     |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `booking_operation`           | `environment`, `version`, `service`, `source` (`operation` \| `request`), `operation` (`create` \| `cancel` \| `reschedule` \| `edit`), `phase` (`accepted` \| `pending` \| `confirmed` \| `failed` \| `recovered` \| `compensation`), `outcome` (`success` \| `conflict` \| `validation` \| `rate_limited` \| `provider` \| `transport` \| `storage` \| `exhausted`), `reason` (bounded enum), `duration_minutes`, `latency_ms` | Durable Mongo transition, or a request-level validation/conflict/429 | Logical operations: `phase=accepted` and `source=operation` for that `operation`. Request 409/validation/429: `source=request` for that outcome |
| `booking_operation_heartbeat` | `environment`, `version`, `service`, `pending_count`, `oldest_pending_age_ms`, `retry_exhausted_count`, `computedAt`                                                                                                                                                                                                                                                                                                             | Every five minutes, including all zeros                              | One gauge sample per backend process interval. Missing samples mean missing telemetry, not an idle queue                                        |

#### Monitoring

Meeting dashboard (conversion, reliability, pending work, recovery):
https://us.posthog.com/project/165441/dashboard/2093461.
Provider
connection health stays on Sync health
https://us.posthog.com/project/165441/dashboard/1905421. Do not join
browser funnels and server operations as one population.

### Named warts

- **Public booking rate limits are deployment-wide.** `express-rate-limit`
  stores hits in Mongo (`bookingRateLimit`, TTL on `expiresAt`) so every
  app replica shares one budget per limiter prefix and caller key. Public
  routes key on normalized `req.ip` plus slug or reservation id (Express
  `trust proxy = 1`, so Caddy's hop is trusted and guests cannot spoof
  past it). Host admin routes key on the session user id. Limits (all per
  minute): page and slots 60, reservation GET 30, confirm/cancel/
  reschedule/patch 10, admin GET/status 60, admin PUT/claim 20. A 429
  returns `{ code: "RATE_LIMITED" }` with `Retry-After` and does not run
  the controller (no provider write). Store failure is **fail-closed**:
  increment errors become operational 503 `RATE_LIMIT_UNAVAILABLE`, not a
  free pass. Keys are SHA-256 hashed in Mongo; exceeded events log only
  the limiter prefix, never IP, token, or URL. No extra runtime
  (Redis) is required.
- **Cancel, edit, and reschedule tokens travel in the query string.** The
  bearer lives in `?token=` on `/meet/confirmed/:id`, `/meet/cancel/:id`,
  and `/meet/reschedule/:id`, so it can appear in **browser history** and in
  the Referer header of the _next_ site if the guest clicks an outbound
  link before the token expires at `slotEnd`. Compass telemetry (PostHog
  pageviews, replay, exceptions, HTTP logs exported to PostHog) rewrites
  those URLs and strips `token=` before send; this does not claim that
  historical events were audited or purged, and it cannot rewrite the
  guest's local history. Accepted for v1: a fragment or POST landing page
  would break the confirmation permalink. Changing token transport is out
  of scope.
- **Guest email is not editable after confirm.** The attendee identity and
  Google invite are bound to the address collected at booking. Changing it
  would send a new invitation, which Compass does not do.
- **Keyboard-targeted event is not in the event-jump store.** f4 targeting
  lives as a local ref plus DOM focus in the hint hook
  (`apps/calendar-web/src/shortcuts/shift-hint/event-jump.store.ts`). Enter has
  nothing in that store to check.
- **Host-edited events keep their schedule on guest notes edits.** Guest
  details PATCHes are content-only. Guest reschedule writes schedule only
  and claims the target interval with the same durable overlap primitive
  as create, so a concurrent host edit is not blindly overwritten. Each
  accepted guest edit mints its own operation identity for Sync, so a
  later matching notes or slot change still applies and a retry reuses
  the in-flight identity.
- **Confirm is fail-closed.** When Sync reports `bookable: false`, slots
  disappear and confirm returns `409`.
- **New-meetings claim uses a lastGuestActionAt cursor index.**
  `POST /api/booking/page/new-meetings/claim` counts and returns the
  latest guest action after `hostNoticedAt`, then stamps that cursor
  (including `_id` ties). The
  `booking_reservation_page_guest_action` index backs the scan.

## Related docs

- [Product Suite Boundaries](../architecture/product-suite-boundaries.md)
- [Event Domain Model](../architecture/event-domain-model.md)
- [Attendees, Contacts, And RSVP](./attendees.md)
- [Google Sync And SSE Flow](./google-sync-and-sse-flow.md)
- [Billing And Trial](./billing.md)
