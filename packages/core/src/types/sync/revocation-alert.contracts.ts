import { z } from "zod/v4";
import {
  ConnectionIdSchema,
  PrincipalIdSchema,
  ProviderCalendarIdSchema,
  TenantIdSchema,
} from "@core/types/sync/identity.contracts";

// Internal service-only contract: identifiers, never account or event details.
export const RevocationEpisodeKeySchema = z.strictObject({
  tenantId: TenantIdSchema,
  principalId: PrincipalIdSchema,
  connectionId: ConnectionIdSchema,
  episodeId: z.string().uuid(),
});
export type RevocationEpisodeKey = z.infer<typeof RevocationEpisodeKeySchema>;

export const RevocationEpisodeSchema = RevocationEpisodeKeySchema.extend({
  calendarIds: z.array(ProviderCalendarIdSchema),
  startedAt: z.iso.datetime(),
});
export const PendingRevocationsSchema = z.object({
  episodes: z.array(RevocationEpisodeSchema),
});
export const RevocationStatusSchema = z.object({
  episode: RevocationEpisodeSchema.nullable(),
});
export const RevocationAckSchema = z.object({ acknowledged: z.boolean() });
