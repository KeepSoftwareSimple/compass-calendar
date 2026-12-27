/**
 * Anonymous events always move to the account after sign-in: Compass Calendar
 * is free, so billing never holds them back.
 */
export async function resolveShouldSyncPendingLocalEvents(): Promise<boolean> {
  return true;
}
