# Share Availability

Pick a few times on the calendar and copy a short message that lists them,
ready to paste into mail, Slack or a text. It is the quick alternative to
sending a booking link: the times you don't pick stay yours.

## Using it

- **Start:** press `A` on the week or day view, or run **Share availability**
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
- **Copy:** `Mod+Enter` or **Copy message** copies the message and leaves
  picking. **Close** (`Escape`, or `A` again) leaves without copying and keeps
  the picks, so pressing `A` again brings them back.

Picks change weeks with `J` / `K` like everything else, so one message can
cover more than one week. A share holds at most 20 times.

## Booking link

When you are signed in and have saved a Meetings page address (the page
itself can be off), Copy also makes a one-time link that books only the
times you picked and adds it as the message's last line:
`Pick one here and it's booked: <link>`. The guest lands on the first
offered day and can book one time, once. Without a Meetings page, the panel
offers **Set up Meetings** and the message has no link. If the link can't be
made (for example, the account has no full plan), the times are still
copied without it.

## Message format

One line per day, in order, with times in the calendar's timezone:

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
- Keys: `apps/calendar-web/src/availability/useAvailabilityShortcuts.ts`
- Pointer and Enter routing: `useGridPointerDraft.ts` and `draftActions.setFormOpen` in `draft.store.ts`

Telemetry: `availability_picking_started` (`source`) and
`availability_copied` (`windows`, `with_link`).
