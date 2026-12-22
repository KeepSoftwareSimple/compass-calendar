import {
  type AdminPutBookingPageInput,
  BOOKING_MAX_MEETING_TYPES,
} from "@core/types/booking.contracts";
import { type CalendlyImportResult } from "@core/types/calendly-import.contracts";
import {
  formMeetingTypes,
  meetingTypesPatch,
  newMeetingTypeId,
} from "@web/booking/booking-meeting-types.util";

type ImportForm = Pick<
  AdminPutBookingPageInput,
  "durationMinutes" | "meetingTypes"
>;

const joinWithAnd = (parts: readonly string[]): string =>
  parts.length <= 1
    ? (parts[0] ?? "")
    : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;

/**
 * Turn a Calendly import into a form patch plus what to tell the host.
 * Meeting types and hours replace the form's; the rest only fills in what
 * Calendly has. Imported types reuse the form's type ids in order, so
 * existing `?type=` links keep pointing at a type.
 */
export function calendlyImportPatch(
  form: ImportForm,
  result: CalendlyImportResult,
  makeId: (taken: readonly string[]) => string = newMeetingTypeId,
): { patch: Partial<AdminPutBookingPageInput>; summary: string[] } {
  const patch: Partial<AdminPutBookingPageInput> = {};
  const imported: string[] = [];

  if (result.meetingTypes.length > 0) {
    const taken = formMeetingTypes(form).map((type) => type.id);
    const types = result.meetingTypes.map((type, index) => {
      const id = taken[index] ?? makeId(taken);
      if (!taken.includes(id)) taken.push(id);
      return {
        id,
        label: type.label,
        durationMinutes: type.durationMinutes,
      };
    });
    Object.assign(patch, meetingTypesPatch(types));
    imported.push(
      result.meetingTypes.length === 1
        ? "1 meeting type"
        : `${result.meetingTypes.length} meeting types`,
    );
  }
  if (result.weeklyAvailability.length > 0) {
    patch.weeklyAvailability = result.weeklyAvailability;
    imported.push("weekly hours");
  }
  if (result.timeZone) {
    patch.timeZone = result.timeZone;
    imported.push("time zone");
  }
  if (result.meetingBufferMinutes > 0) {
    patch.meetingBufferMinutes = result.meetingBufferMinutes;
    imported.push(`a ${result.meetingBufferMinutes} minute buffer`);
  }
  if (result.meetingLocation) {
    patch.meetingLocation = result.meetingLocation;
    imported.push("location");
  }
  if (result.guestQuestion) {
    patch.guestQuestion = result.guestQuestion;
    imported.push("guest question");
  }

  if (imported.length === 0) {
    return {
      patch,
      summary: [
        "Calendly had no active one-on-one meeting types or weekly hours to bring over.",
      ],
    };
  }

  const summary = [
    `Imported ${joinWithAnd(imported)} from Calendly. Check them below, then save.`,
  ];
  const rounded = result.meetingTypes.filter(
    (type) => type.calendlyDurationMinutes !== type.durationMinutes,
  );
  if (rounded.length > 0) {
    summary.push(
      `Lengths changed to the closest Compass offers: ${rounded
        .map(
          (type) =>
            `${type.label} (${type.calendlyDurationMinutes} min is now ${type.durationMinutes} min)`,
        )
        .join(", ")}.`,
    );
  }
  if (result.skippedEventTypes.length > 0) {
    summary.push(
      `Not imported: ${result.skippedEventTypes.join(", ")}. Compass Meetings offers up to ${BOOKING_MAX_MEETING_TYPES} one-on-one meeting types.`,
    );
  }
  return { patch, summary };
}
