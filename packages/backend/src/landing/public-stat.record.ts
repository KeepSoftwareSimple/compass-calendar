/**
 * Counters behind the public numbers on the homepage:
 * - `deletedSignups`: verified accounts their owners have since deleted, so
 *   the signup count keeps them after their user row is gone.
 * - `xMentionReads:YYYY-MM`: X posts read for the homepage's live posts
 *   mystery that month, with the spending alerts already sent.
 */
export type PublicStatRecord =
  | { _id: "deletedSignups"; count: number }
  | { _id: `xMentionReads:${string}`; count: number; alerted?: number[] };
