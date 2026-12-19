import { z } from "zod/v4";
import { zObjectId } from "@core/types/object-id.schema";

const SealedSchema = z.strictObject({
  ciphertext: z.string(),
  iv: z.string(),
  tag: z.string(),
  keyVersion: z.number().int(),
});

/**
 * One host's Zoom grant. Both tokens are sealed with the credential key, the
 * same one Sync uses for calendar refresh tokens.
 */
export const ZoomConnectionRecordSchema = z.strictObject({
  _id: zObjectId,
  userId: zObjectId,
  zoomUserId: z.string().min(1),
  email: z.string().nullable(),
  accessToken: SealedSchema,
  accessTokenExpiresAt: z.date(),
  refreshToken: SealedSchema,
  createdAt: z.date(),
  updatedAt: z.date(),
});
export type ZoomConnectionRecord = z.infer<typeof ZoomConnectionRecordSchema>;
