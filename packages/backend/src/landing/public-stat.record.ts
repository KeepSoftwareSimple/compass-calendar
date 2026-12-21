/**
 * Counters behind the public numbers on the homepage. The only one today is
 * `deletedSignups`: verified accounts their owners have since deleted, so the
 * signup count keeps them after their user row is gone.
 */
export type PublicStatRecord = {
  _id: "deletedSignups";
  count: number;
};
