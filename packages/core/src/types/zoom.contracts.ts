import { z } from "zod/v4";

/**
 * Whether this deployment offers Zoom (`available`), and whether the signed-in
 * host has connected it. While connected, new bookings get a Zoom link.
 */
export const ZoomStatusResponseSchema = z.strictObject({
  available: z.boolean(),
  connected: z.boolean(),
  email: z.string().nullable(),
});
export type ZoomStatusResponse = z.infer<typeof ZoomStatusResponseSchema>;

export const ZoomConnectResponseSchema = z.strictObject({
  url: z.url(),
});
export type ZoomConnectResponse = z.infer<typeof ZoomConnectResponseSchema>;

/** Query flag the Zoom callback adds when it sends the host back. */
export const ZOOM_RESULT_SEARCH_PARAM = "zoom";
export const ZoomResultSchema = z.enum(["connected", "error"]);
export type ZoomResult = z.infer<typeof ZoomResultSchema>;
