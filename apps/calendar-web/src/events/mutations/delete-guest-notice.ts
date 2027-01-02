import { type Calendar } from "@core/types/calendar.contracts";
import { type Event } from "@core/types/event.contracts";

/**
 * Guests who get the calendar's cancellation email when the user deletes
 * this event: every guest but the user, on an event the user organizes on a
 * calendar that can invite. Empty when Compass can't tell the user is the
 * organizer, so it never claims guests were told when they weren't.
 */
export function guestsNotifiedOnDelete(
  event: Event | null | undefined,
  calendar: Calendar | undefined,
): string[] {
  if (event?.content.kind !== "details") return [];
  const accountEmail = calendar?.accountEmail?.trim().toLowerCase();
  if (!accountEmail || !calendar?.capabilities.canInviteAttendees) return [];
  const { organizer, attendees = [] } = event.content;
  if (organizer?.email.trim().toLowerCase() !== accountEmail) return [];
  return attendees
    .filter(({ email }) => email.trim().toLowerCase() !== accountEmail)
    .map(({ displayName, email }) => displayName ?? email);
}

/** "Deleted. Ada was notified." / "Ada and Bo were" / "3 guests were". */
export function guestNotifiedDeletedMessage(guests: readonly string[]): string {
  if (guests.length === 1) return `Deleted. ${guests[0]} was notified.`;
  if (guests.length === 2) {
    return `Deleted. ${guests[0]} and ${guests[1]} were notified.`;
  }
  return `Deleted. ${guests.length} guests were notified.`;
}
