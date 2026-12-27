import { createExternalStore } from "@web/common/utils/external-store.util";

/**
 * Why the last provider sign-in failed, for the login form to show. A toast
 * would stay hidden behind the login modal the failure sends people back to.
 */
const providerSignInError = createExternalStore<string | null>(null);

export const readProviderSignInError = providerSignInError.get;
export const subscribeProviderSignInError = providerSignInError.subscribe;

export function setProviderSignInError(message: string | null): void {
  providerSignInError.set(message);
}
