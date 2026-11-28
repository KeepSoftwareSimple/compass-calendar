import { z } from "zod/v4";
import { TimeZoneSchema } from "@core/types/domain-primitives";
import { EventScheduleSchema } from "@core/types/event.contracts";
import { SyncEventCalendarIdSchema } from "@core/types/sync/event.contracts";

export const EventHistoryQuerySchema = z.strictObject({
  date: z.iso.date(),
  timeZone: TimeZoneSchema,
  calendarIds: z.array(SyncEventCalendarIdSchema),
});
export type EventHistoryQuery = z.input<typeof EventHistoryQuerySchema>;

export const EventHistoryResponseSchema = z.object({
  events: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      schedule: EventScheduleSchema,
    }),
  ),
  historyComplete: z.boolean(),
});
