import { z } from "zod/v4";
import { zObjectId } from "@core/types/object-id.schema";
import { RevocationEpisodeKeySchema } from "@core/types/sync/revocation-alert.contracts";

export const EmailSendStatusSchema = z.enum([
  "queued",
  "sent",
  "skipped",
  "canceled",
  "failed",
]);

export const EmailSendSequenceSchema = z.enum([
  "welcome",
  "booking-host",
  "booking-reconnect",
  "booking-guest",
  "reflection",
  "billing",
]);

export const EmailSendRecordSchema = z.strictObject({
  reflection: z
    .object({
      date: z.iso.date(),
      timeZone: z.string(),
      cadence: z.enum(["daily", "weekly"]),
      memoryIds: z.array(z.string()).optional(),
      prepared: z
        .object({
          subject: z.string(),
          html: z.string(),
          text: z.string(),
          pdfBase64: z.string().nullable().optional(),
          pngBase64: z.string().nullable().optional(),
          memoryIds: z.array(z.string()),
          calendarIds: z.array(z.string()),
          lifeRevision: z.number().int().nonnegative(),
          hiddenDigest: z.string(),
        })
        .optional(),
    })
    .optional(),
  _id: z.string(),
  userId: zObjectId,
  sequence: EmailSendSequenceSchema,
  stepKey: z.string().trim().min(1).max(64),
  reservationId: zObjectId.optional(),
  reconnectEpisode: RevocationEpisodeKeySchema.optional(),
  status: EmailSendStatusSchema,
  sendAt: z.date(),
  attemptCount: z.number().int().nonnegative(),
  nextAttemptAt: z.date(),
  lastError: z.string().trim().max(500).nullable(),
  providerMessageId: z.string().nullable(),
  sentAt: z.date().nullable(),
  deliveredAt: z.date().nullable(),
  previewLoop: z.boolean().optional(),
  recipientEmail: z.string().trim().min(1).optional(),
  previewLoopGeneration: z.number().int().positive().optional(),
  createdAt: z.date(),
  updatedAt: z.date(),
});
export type EmailSendRecord = z.infer<typeof EmailSendRecordSchema>;
