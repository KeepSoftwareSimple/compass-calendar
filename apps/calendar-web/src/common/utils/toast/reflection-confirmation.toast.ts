import { showStatusToast } from "@web/common/utils/toast/status-toast.util";

/** Shown once, when turning reflections on queued the confirmation email. */
export const REFLECTION_CONFIRMATION_SENT =
  "We just sent you a confirmation email. Check your inbox to make sure it arrived.";

export function showReflectionConfirmationSentToast(): void {
  showStatusToast("reflection-confirmation-sent", REFLECTION_CONFIRMATION_SENT);
}
