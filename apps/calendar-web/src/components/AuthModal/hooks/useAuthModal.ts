import { useNavigate, useSearch } from "@tanstack/react-router";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
} from "react";
import { QUICK_ADD_SEARCH_PARAM } from "@core/shortcuts/quick-add-search-param";
import {
  type BillingCheckoutRequest,
  BillingPlanIntervalSchema,
  BillingPromotionCodeSchema,
} from "@core/types/billing.types";
import {
  clearAuthDeepLinkHold,
  resumeAuthDeepLinkHold,
} from "@web/api/util/api.util";
import { useSession } from "@web/auth/compass/session/useSession";
import { isPromoExpired } from "@web/billing/promo-expiry";
import {
  isSearchFlagOn,
  type SearchFlag,
  searchFlagValue,
} from "@web/common/utils/parse/search-flag.util";
import { type OpenStartTrialStepOptions } from "@web/components/AuthModal/auth-modal-runtime";
import {
  settingsFocusFromSearch,
  settingsPageFromSearch,
} from "@web/settings/settings.search";
import {
  type SettingsFocus,
  type SettingsPage,
} from "@web/settings/settings.store";

export type AuthView =
  | "login"
  | "loginAfterReset"
  | "signUp"
  | "startTrial"
  | "forgotPassword"
  | "resetPassword";

/**
 * The `?auth=` URL param is the single source of truth for the auth modal:
 * param present = modal open on that view, param absent = modal closed.
 * Opening pushes a history entry, so the browser back button closes the
 * modal; view switches and closing replace the entry, so one back press
 * always exits.
 */
export const VIEW_TO_PARAM: Record<AuthView, string> = {
  login: "login",
  loginAfterReset: "login-after-reset",
  signUp: "signup",
  startTrial: "trial",
  forgotPassword: "forgot",
  resetPassword: "reset",
};

const PARAM_TO_VIEW = Object.fromEntries(
  Object.entries(VIEW_TO_PARAM).map(([view, param]) => [param, view]),
) as Record<string, AuthView>;

export interface AuthSearch {
  auth?: string;
  checkout?: SearchFlag;
  plan?: BillingCheckoutRequest["plan"];
  promo?: string;
  token?: string;
  /** ?play=1 launches the shortcut practice game directly (any value). */
  play?: SearchFlag;
  /** ?meetingSetup=1 opens Meeting settings from the public /meet footer. */
  meetingSetup?: SearchFlag;
  /** ?meetingPublish=1 keeps the sign-up copy tied to the guest publish hand-off. */
  meetingPublish?: SearchFlag;
  /** ?settings=<page> opens Settings on that page (welcome email CTAs). */
  settings?: SettingsPage;
  /** ?focus=<control> focuses one control on the opened Settings page. */
  focus?: SettingsFocus;
  /** ?quickAdd=1 opens the command palette in create mode. */
  quickAdd?: SearchFlag;
}

export function validateAuthSearch(
  search: Record<string, unknown>,
): AuthSearch {
  const promo = BillingPromotionCodeSchema.safeParse(search.promo).data;
  // A link for an offer that has ended opens the app as usual, with no
  // checkout panel or offer copy.
  const promoEnded = promo !== undefined && isPromoExpired(promo);
  return {
    checkout: promoEnded ? undefined : searchFlagValue(search.checkout),
    plan: BillingPlanIntervalSchema.safeParse(search.plan).data,
    promo: promoEnded ? undefined : promo,
    auth: typeof search.auth === "string" ? search.auth : undefined,
    token: typeof search.token === "string" ? search.token : undefined,
    play: searchFlagValue(search.play),
    meetingSetup: searchFlagValue(search.meetingSetup),
    meetingPublish:
      typeof search.auth === "string" &&
      search.auth.toLowerCase() !== VIEW_TO_PARAM.startTrial &&
      isSearchFlagOn(searchFlagValue(search.meetingPublish))
        ? 1
        : undefined,
    settings: settingsPageFromSearch(search.settings),
    focus: settingsFocusFromSearch(search.focus),
    quickAdd: searchFlagValue(search[QUICK_ADD_SEARCH_PARAM]),
  };
}

interface AuthModalContextValue {
  isOpen: boolean;
  currentView: AuthView;
  openModal: (view?: AuthView) => void;
  openStartTrialStep: (options?: OpenStartTrialStepOptions) => void;
  closeModal: () => void;
  setView: (view: AuthView) => void;
}

const defaultContextValue: AuthModalContextValue = {
  isOpen: false,
  currentView: "login",
  openModal: () => {},
  openStartTrialStep: () => {},
  closeModal: () => {},
  setView: () => {},
};

export const AuthModalContext =
  createContext<AuthModalContextValue>(defaultContextValue);

/**
 * Hook to access auth modal state and controls
 *
 * Must be used within an AuthModalProvider
 */
export function useAuthModal(): AuthModalContextValue {
  return useContext(AuthModalContext);
}

function getViewFromParam(param: string | undefined): AuthView | null {
  return param ? (PARAM_TO_VIEW[param.toLowerCase()] ?? null) : null;
}

/**
 * Hook to create auth modal state
 *
 * Used by AuthModalProvider to create the context value
 */
export function useAuthModalState(): AuthModalContextValue {
  const { auth } = useSearch({ from: "__root__" });
  const navigate = useNavigate();
  const { authenticated } = useSession();
  const view = getViewFromParam(auth);

  const setAuthView = useCallback(
    (nextView: AuthView | null) => {
      if (nextView !== null) {
        resumeAuthDeepLinkHold();
      }
      // Only opening from a closed state pushes an entry; view switches and
      // closing replace it, so the modal occupies at most one history entry.
      const replace = !(nextView !== null && view === null);
      navigate({
        to: ".",
        replace,
        search: (prev) => ({
          ...prev,
          auth: nextView ? VIEW_TO_PARAM[nextView] : undefined,
          meetingPublish:
            nextView != null && nextView !== "startTrial" && view != null
              ? prev.meetingPublish
              : undefined,
        }),
      });
    },
    [navigate, view],
  );

  useEffect(() => {
    if (!authenticated || !auth) return;
    if (view === "startTrial") return;
    navigate({
      to: ".",
      replace: true,
      search: (prev) => ({
        ...prev,
        auth: undefined,
        meetingPublish: undefined,
      }),
    });
  }, [authenticated, auth, navigate, view]);

  const openStartTrialStep = useCallback(
    (options?: OpenStartTrialStepOptions) => {
      const replace = options?.replace ?? !(view === null);
      navigate({
        to: ".",
        replace,
        search: (prev) => ({
          ...prev,
          auth: VIEW_TO_PARAM.startTrial,
          meetingPublish: undefined,
        }),
      });
    },
    [navigate, view],
  );

  return useMemo(
    () => ({
      isOpen: view !== null && (!authenticated || view === "startTrial"),
      currentView: view ?? "login",
      openModal: (nextView: AuthView = "login") => setAuthView(nextView),
      openStartTrialStep,
      closeModal: () => {
        clearAuthDeepLinkHold();
        setAuthView(null);
      },
      setView: (nextView: AuthView) => setAuthView(nextView),
    }),
    [authenticated, view, setAuthView, openStartTrialStep],
  );
}
