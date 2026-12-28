# Share Availability

Pick a few times on the calendar and copy a short message that lists them,
ready to paste into mail, Slack or a text. It is the quick alternative to
sending a booking link: the times you don't pick stay yours.

## Using it

- **Start:** click the **Share availability** icon in the sidebar's icon
  row (week and day views), press `A`, or run **Share availability**
  from the command palette (`Mod+K`). The sidebar shows the Share
  availability panel while you pick.
- **Pick with the mouse:** drag on the timed grid to add a time. A click adds
  an hour from the clicked slot. Picked times show as outlined accent blocks
  and merge when they touch. All-day picks are ignored.
- **Pick from the keyboard:** `Shift+Arrows` places a block the way
  place-create does, and `Enter` adds it as a picked time instead of opening
  the event form.
- **Review:** the panel lists each picked time with a remove button and shows
  the message exactly as it will paste.
- **Undo:** `Mod+Z` steps back the last add, remove or restore. Event undo
  waits until you leave picking.
- **Copy:** `Mod+Enter` or **Copy message** copies the message and leaves
  picking. A second press while the link is being made does nothing, so only
  one link is made. **Close** (`Escape`, or `A` again) leaves without copying.
- **Start fresh, or bring the last picks back:** each time you press `A` the
  panel starts empty. The last round's picks (closed or copied) wait behind
  **Bring back your last N times**, or `Mod+Z` on an empty panel. Times that
  have already started are left out.

Picks change weeks with `J` / `K` like everything else, so one message can
cover more than one week. A share holds at most 20 times, and times that
have already started can't be picked; both say so in a toast. Leaving for
Month or Life view ends the round (the picks can still be brought back).

## Booking link

When you are signed in, have full Meetings access and have saved a Meetings
page address (the page itself can be off), Copy also makes a one-time link that books only the
times you picked and adds it as the message's last line:
`If it's easier, you can book one of these times here: <link>`. The panel
previews it with your page address. The guest lands on the first offered day
and can book one time, once. Times you pick stay bookable even when an event
(such as a placeholder) sits under them: busy calendars, buffer and minimum
notice don't apply to offered times. Only a time someone has already booked
drops out. The link opens the guest's page in the message's timezone
(`?tz=`), and the guest can still switch it there. Without full access, the panel offers a separate **Copy booking link** action
for a live public page. If Compass reports a booking blocker, the panel
offers **Manage Meetings** instead of sharing that link. The reusable link uses regular availability, not the
picked times. Without a live Meetings page, the panel offers **Set up
Meetings** for a free page. The picked-times message remains free and
contains no link. If the link can't be
made (for example, the account has no full plan), the times are still
copied without it.

## Message format

One line per day, in order. Times are in the calendar's timezone unless you
pick another under **Times in** in the panel, such as the guest's. Each round
starts back on the calendar's timezone.

```text
Here are a few times that work for me (CST):

Mon, Jan 4: 10:00 to 11:30 AM, 1:00 to 2:00 PM
Tue, Jan 5: 2:00 to 4:00 PM
```

With a second timezone showing (`Z`), each range adds the other zone, for
example `10:00 to 11:30 AM CST (5:00 to 6:30 PM GMT+1)`. A time that runs
past midnight is split across the two days.

## Code

- Message formatter and window schema: `packages/core/src/booking/availability-message.ts`
- Picking state: `apps/calendar-web/src/availability/availability.store.ts`
- Grid blocks: `apps/calendar-web/src/availability/GridOfferedWindows.tsx`
- Sidebar panel and copy: `apps/calendar-web/src/availability/AvailabilityPanel.tsx`, `copy-availability.ts`
- Timezone for shared times: `apps/calendar-web/src/availability/ShareTimeZonePicker.tsx`
- Keys: `apps/calendar-web/src/availability/useAvailabilityShortcuts.ts`
- Pointer and Enter routing: `useGridPointerDraft.ts` and `draftActions.setFormOpen` in `draft.store.ts`

Telemetry: `availability_picking_started` (`source`) and
`availability_copied` (`windows`, `with_link`, `other_time_zone`).
