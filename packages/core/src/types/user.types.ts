import type SupertokensUserMetadata from "supertokens-node/recipe/usermetadata";
import { type z } from "zod/v4";
import {
  type LifePreferencesResponse,
  type ReflectionPreferences,
} from "@core/types/life-preferences.contracts";
import {
  type GoogleConnectionState,
  GoogleConnectionStateSchema,
  type SyncConnectionSummary,
  SyncConnectionSummarySchema,
  UserMetadataSchema,
  type UserProfile,
  UserProfileSchema,
} from "@core/types/user.profile.contracts";
import { type ProviderKind } from "./sync/identity.contracts";

export {
  type GoogleConnectionState,
  GoogleConnectionStateSchema,
  type SyncConnectionSummary,
  SyncConnectionSummarySchema,
  UserMetadataSchema,
  type UserProfile,
  UserProfileSchema,
};

/**
 * One login method on a Compass user. Identity is `(provider, subjectId)`;
 * `email` is display data and is never the lookup key by itself.
 */
export interface Schema_UserIdentity {
  provider: ProviderKind;
  subjectId: string;
  email: string;
  displayName?: string;
  picture?: string;
  linkedAt: Date;
}

export interface Schema_User {
  lifePreferences?: LifePreferencesResponse;
  reflectionPreferences?: ReflectionPreferences & { optedInAt?: Date };
  reflectionNextSendAt?: Date;
  email: string;
  firstName: string;
  lastName: string;
  name: string;
  locale: string;
  /**
   * Login methods linked to this Compass user. `google.googleId` stays
   * populated for one release while rows are dual-written and backfilled.
   */
  identities?: Schema_UserIdentity[];
  google?: {
    googleId: string;
    picture: string;
    // Legacy pre-Sync credential slot. Sync's credential store is the only
    // authority now: nothing writes this anymore, and account deletion
    // revokes via Sync's principal purge. Optional because rows written
    // before the cutover still carry it.
    gRefreshToken?: string;
  };
  signedUpAt?: Date;
  /**
   * When a password account confirmed its address from the confirmation
   * email. Google, Microsoft, and Apple logins prove the address themselves.
   */
  emailConfirmedAt?: Date;
  lastLoggedInAt?: Date;
  /** Last time this user's client connected to the SSE stream -- touched on
   *  every (re)connect, distinct from `lastLoggedInAt`'s sign-in moment.
   *  Used to tell an active user apart from an abandoned account (A40). */
  lastSeenAt?: Date;
  /**
   * Trial/subscription state. Optional and absent for every user who
   * existed before this field shipped -- treat absence as "none" (never
   * started a trial), matching the established incremental-field pattern
   * for this schema.
   */
  billing?: Schema_UserBilling;
  /** One card-free, Meetings-only trial per account, independent of Calendar. */
  meetPaymentTrial?: { startedAt: Date; endsAt: Date };
  /** Referral link and attribution. Absent until either side is used. */
  referral?: Schema_UserReferral;
  /**
   * Welcome-sequence email preferences. Optional and absent for users who
   * existed before this field shipped. Either timestamp stops the dispatch
   * loop from sending further queued rows.
   */
  emailPreferences?: {
    /** The recipient clicked the unsubscribe link. */
    unsubscribedAt?: Date;
    /** The provider reported a hard bounce or complaint. */
    suppressedAt?: Date;
    /** Host opted out of booking guest-action alert emails only. */
    bookingHostEmailDisabledAt?: Date;
    reflectionDisabledAt?: Date;
  };
  /**
   * Automation / journey test account. Excluded from billing funnels and
   * lifecycle email. Set at first signup when the email or request header
   * matches operator synthetic rules.
   */
  isSynthetic?: boolean;
}

/**
 * Total subscription union. Adding a member without updating
 * `WRITE_ACCESS_BY_STATUS` is a compile error.
 *
 * - `none` — legacy row, pre-backfill. Hosted derivation maps this to
 *   `awaiting_checkout` (read-only). Self-host never consults this map.
 * - `awaiting_checkout` — account exists, no Stripe subscription. read-only.
 * - `trialing` — Stripe Checkout trial in progress. writable.
 * - `active` — paid. writable.
 * - `past_due` — dunning window. writable + banner.
 * - `canceled` — subscription canceled. read-only.
 * - `expired` — trial or unpaid ended. read-only.
 */
export type BillingSubscriptionStatus =
  | "none"
  | "awaiting_checkout"
  | "trialing"
  | "active"
  | "past_due"
  | "canceled"
  | "expired";

export interface Schema_UserBilling {
  subscriptionStatus: BillingSubscriptionStatus;
  trialStartedAt?: Date;
  trialEndsAt?: Date;
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  stripePriceId?: string;
  currentPeriodEnd?: Date;
  cancelAtPeriodEnd?: boolean;
  lastStripeEventAt?: Date;
  backfilledAt?: Date;
}

/**
 * Both sides of a referral live on the user row:
 * - `code` is this account's own link code, created the first time it's shown.
 * - `referredBy*` record the friend whose link brought this account in. Set
 *   once, only for a new account that never subscribed.
 * - `rewardedAt` marks that the referrer has been credited for this account's
 *   first real payment, so the credit is granted once.
 */
export interface Schema_UserReferral {
  code?: string;
  referredByUserId?: string;
  referredByCode?: string;
  referredAt?: Date;
  rewardedAt?: Date;
}

// Intersection (not extends): SuperTokens JSONObject's string index signature
// rejects a nested `google.connection` object on an interface extends clause,
// even though every field is JSON-safe.
export type UserMetadata = SupertokensUserMetadata.JSONObject &
  z.infer<typeof UserMetadataSchema>;
