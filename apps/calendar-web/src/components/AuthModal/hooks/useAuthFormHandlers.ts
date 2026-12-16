import { type AnyRouter, useRouter, useSearch } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { CHECKOUT_RESET_HEADER } from "@core/constants/billing.constants";
import {
  type EmailSignupClientSignals,
  emailSignupAbuseFormFields,
} from "@web/auth/compass/email-signup-abuse.signals";
import { getEmailPasswordPort } from "@web/auth/compass/hooks/emailpassword.port";
import { useCompleteAuthentication } from "@web/auth/compass/hooks/useCompleteAuthentication";
import {
  type ForgotPasswordFormData,
  type LogInFormData,
  type ResetPasswordFormData,
  type SignUpFormData,
} from "@web/auth/compass/schemas/auth.schemas";
import { scheduleSignupCompleted } from "@web/auth/posthog/signup-completed-coordinator";
import {
  trackSignupFailed,
  trackSignupStep,
} from "@web/auth/posthog/signup-funnel";
import { track } from "@web/auth/posthog/track";
import { rememberSignupTrialMethod } from "@web/billing/signup-trial.util";
import { isSearchFlagOn } from "@web/common/utils/parse/search-flag.util";
import { getAuthSubmitErrorMessage } from "./useAuthFormHandlers.util";
import { type AuthSearch, type AuthView } from "./useAuthModal";

async function commitAuthSearch(
  router: AnyRouter,
  search: (prev: AuthSearch) => AuthSearch,
) {
  const location = router.buildLocation({
    to: ".",
    search,
    _includeValidateSearch: true,
  });
  router.history.replace(location.href, location.state);
  await router.load({ sync: true });
}

interface UseAuthFormHandlersOptions {
  currentView: AuthView;
  closeModal: () => void;
  authToken?: string;
  setView: (view: AuthView) => void;
}

export interface UseAuthFormHandlersResult {
  isSubmitting: boolean;
  submitError: string | null;
  handleSignUp: (
    data: SignUpFormData,
    signals: EmailSignupClientSignals,
  ) => Promise<void>;
  handleLogin: (data: LogInFormData) => Promise<void>;
  handleForgotPassword: (data: ForgotPasswordFormData) => Promise<void>;
  handleResetPassword: (data: ResetPasswordFormData) => Promise<void>;
}

export function useAuthFormHandlers({
  currentView,
  closeModal,
  authToken,
  setView,
}: UseAuthFormHandlersOptions): UseAuthFormHandlersResult {
  const completeAuthentication = useCompleteAuthentication();
  const router = useRouter();
  const search = useSearch({ strict: false });
  const isCheckout = isSearchFlagOn(search.checkout);
  const { plan, promo } = search;
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const initialAuthTokenRef = useRef<string | undefined>(undefined);
  const tokenCandidate = authToken || search.token || undefined;
  if (initialAuthTokenRef.current === undefined && tokenCandidate) {
    initialAuthTokenRef.current = tokenCandidate;
  }
  const initialAuthToken = initialAuthTokenRef.current;

  // biome-ignore lint/correctness/useExhaustiveDependencies: submit errors should clear when the auth modal changes view.
  useEffect(() => {
    setSubmitError(null);
  }, [currentView]);

  const handleSignUp = useCallback(
    async (data: SignUpFormData, signals: EmailSignupClientSignals) => {
      trackSignupStep("signup_form_submitted", { method: "email" });
      setIsSubmitting(true);
      setSubmitError(null);

      try {
        const response = await getEmailPasswordPort().signUp({
          // Same as signIn below: signing up is always a fresh identity, so
          // never link it to whatever session the browser still holds. A
          // stale cookie would otherwise attach the new account to it.
          shouldTryLinkingWithSessionUser: false,
          formFields: [
            { id: "name", value: data.name },
            { id: "email", value: data.email },
            { id: "password", value: data.password },
            ...emailSignupAbuseFormFields(signals),
          ],
        });

        switch (response.status) {
          case "OK": {
            await completeAuthentication({
              email: response.user.emails[0] ?? data.email,
            });
            scheduleSignupCompleted("email");
            rememberSignupTrialMethod("email");
            closeModal();
            return;
          }
          case "FIELD_ERROR":
            trackSignupFailed("email_field_error", { method: "email" });
            setSubmitError(response.formFields[0]?.error ?? "Sign up failed");
            return;
          case "SIGN_UP_NOT_ALLOWED":
            trackSignupFailed("email_not_allowed", { method: "email" });
            setSubmitError(response.reason);
            return;
        }
      } catch (error) {
        trackSignupFailed("email_request_failed", { method: "email" });
        setSubmitError(getAuthSubmitErrorMessage(error, "Unable to sign up"));
      } finally {
        setIsSubmitting(false);
      }
    },
    [closeModal, completeAuthentication],
  );

  const handleLogin = useCallback(
    async (data: LogInFormData) => {
      setIsSubmitting(true);
      setSubmitError(null);

      try {
        const response = await getEmailPasswordPort().signIn({
          shouldTryLinkingWithSessionUser: false,
          formFields: [
            { id: "email", value: data.email },
            { id: "password", value: data.password },
          ],
        });

        switch (response.status) {
          case "OK":
            await completeAuthentication({
              email: response.user.emails[0] ?? data.email,
              onComplete: closeModal,
            });
            track("login_completed", { method: "email" });
            return;
          case "WRONG_CREDENTIALS_ERROR":
            setSubmitError("Incorrect email or password.");
            return;
          case "FIELD_ERROR":
            setSubmitError(response.formFields[0]?.error ?? "Log in failed");
            return;
          case "SIGN_IN_NOT_ALLOWED":
            setSubmitError(response.reason);
            return;
        }
      } catch (error) {
        setSubmitError(getAuthSubmitErrorMessage(error, "Unable to log in"));
      } finally {
        setIsSubmitting(false);
      }
    },
    [closeModal, completeAuthentication],
  );

  const handleForgotPassword = useCallback(
    async (data: ForgotPasswordFormData) => {
      setIsSubmitting(true);

      try {
        const response = await getEmailPasswordPort().sendPasswordResetEmail({
          formFields: [{ id: "email", value: data.email }],
          ...(isCheckout && {
            options: {
              preAPIHook: async ({ url, requestInit }) => {
                const headers = new Headers(requestInit.headers);
                const checkout = new URLSearchParams({
                  ...(plan && { plan }),
                  ...(promo && { promo }),
                });
                headers.set(CHECKOUT_RESET_HEADER, `?${checkout}`);
                return { url, requestInit: { ...requestInit, headers } };
              },
            },
          }),
        });

        switch (response.status) {
          case "OK":
            return;
          case "FIELD_ERROR":
            throw new Error(
              response.formFields[0]?.error ?? "Unable to send reset email",
            );
          case "PASSWORD_RESET_NOT_ALLOWED":
            throw new Error(response.reason);
        }
      } catch (error) {
        throw new Error(
          getAuthSubmitErrorMessage(error, "Unable to send reset email"),
        );
      } finally {
        setIsSubmitting(false);
      }
    },
    [isCheckout, plan, promo],
  );

  const handleResetPassword = useCallback(
    async (data: ResetPasswordFormData) => {
      setIsSubmitting(true);
      setSubmitError(null);

      try {
        // `supertokens-web-js` reads the reset token from the URL query param
        // at call time, so the navigate must resolve before submitNewPassword
        // runs. We keep the first token we saw (from props or URL) so the
        // flow still works even if the URL changes.
        const token = initialAuthToken;

        if (token) {
          await commitAuthSearch(router, (prev) => ({ ...prev, token }));
        }
        const response = await getEmailPasswordPort().submitNewPassword({
          formFields: [{ id: "password", value: data.password }],
        });

        switch (response.status) {
          case "OK":
            await commitAuthSearch(router, (prev) => {
              const { token: _token, ...rest } = prev;
              return rest;
            });
            setView("loginAfterReset");
            return;
          case "FIELD_ERROR":
            setSubmitError(
              response.formFields[0]?.error ?? "Unable to reset password",
            );
            return;
          case "RESET_PASSWORD_INVALID_TOKEN_ERROR":
            setSubmitError(
              "This reset link is invalid or expired. Request a new one.",
            );
            return;
        }
      } catch (error) {
        setSubmitError(
          getAuthSubmitErrorMessage(error, "Unable to reset password"),
        );
      } finally {
        setIsSubmitting(false);
      }
    },
    [initialAuthToken, router, setView],
  );

  return {
    isSubmitting,
    submitError,
    handleSignUp,
    handleLogin,
    handleForgotPassword,
    handleResetPassword,
  };
}
