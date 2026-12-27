import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { Status } from "@core/errors/status.codes";
import { type UserProfile } from "@core/types/user.types";
import { UserApi } from "@web/api/user.api";
import { isBackendUnavailableError } from "@web/api/util/backend-unavailable-error.util";
import { isProviderAuthCallbackPath } from "@web/auth/callback/is-provider-auth-callback-path";
import {
  getLastKnownEmail,
  hasUserEverAuthenticated,
  markUserAsAuthenticated,
} from "@web/auth/compass/state/auth.state.util";
import { openAuthModalFromOutsideRouter } from "@web/components/AuthModal/open-auth-modal.util";

export type UseLoadProfileResult = {
  email: string | null;
  profile: UserProfile | null;
  profileEmail: string | null;
  userId: string | null;
  isLoadingProfile: boolean;
  profileNotFound: boolean;
};

/**
 * Fetches the authenticated user profile when `hasAuthenticatedBefore` is true.
 * While loading, exposes the last known email from storage when available.
 */
export function useLoadProfile(
  hasAuthenticatedBefore: boolean,
): UseLoadProfileResult {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isLoadingUser, setIsLoadingUser] = useState(hasAuthenticatedBefore);
  const [profileNotFound, setProfileNotFound] = useState(false);
  const profileRequest = useRef<Promise<void> | null>(null);
  const isAuthenticatedRef = useRef(hasAuthenticatedBefore);
  isAuthenticatedRef.current = hasAuthenticatedBefore;
  const userId = profile?.userId ?? null;
  const profileEmail = profile?.email ?? null;
  const email =
    profileEmail ??
    (profile === null && isLoadingUser ? (getLastKnownEmail() ?? null) : null);

  const loadProfile = useCallback(() => {
    if (profileRequest.current) {
      return profileRequest.current;
    }

    setIsLoadingUser(true);
    setProfileNotFound(false);

    profileRequest.current = UserApi.getProfile()
      .then((userProfile) => {
        // Signed out while this request was in flight — drop the stale response.
        if (!isAuthenticatedRef.current) return;
        setProfile(userProfile);
        markUserAsAuthenticated(userProfile.email);
      })
      .catch((e) => {
        if (!isAuthenticatedRef.current) return;
        const status = (e as { response?: { status?: number } })?.response
          ?.status;
        const isUnauthorized =
          status === Status.UNAUTHORIZED || status === Status.FORBIDDEN;

        if (status === Status.NOT_FOUND) {
          setProfileNotFound(true);
          return;
        }

        if (isUnauthorized) {
          // On an OAuth callback the sign-in is already under way. Opening
          // login here rewrites the URL, which drops the provider's code and
          // state before the callback can exchange them, so an expired old
          // session sent people straight back to login with no message.
          if (
            hasUserEverAuthenticated() &&
            !isProviderAuthCallbackPath(window.location.pathname)
          ) {
            // One clean prompt: seat the login form front and center. No
            // toast, since notices stay hidden while the modal is open.
            void openAuthModalFromOutsideRouter("login");
          }
          return;
        }

        if (isBackendUnavailableError(e)) {
          return;
        }

        console.error("Failed to get user profile", e);
      })
      .finally(() => {
        profileRequest.current = null;
        setIsLoadingUser(false);
      });

    return profileRequest.current;
  }, []);

  useLayoutEffect(() => {
    if (!hasAuthenticatedBefore) {
      setProfile(null);
      setProfileNotFound(false);
      setIsLoadingUser(false);
      return;
    }

    if (profile) return;

    void loadProfile();
  }, [hasAuthenticatedBefore, loadProfile, profile]);

  return {
    email,
    profile,
    profileEmail,
    userId,
    isLoadingProfile: isLoadingUser,
    profileNotFound,
  };
}
