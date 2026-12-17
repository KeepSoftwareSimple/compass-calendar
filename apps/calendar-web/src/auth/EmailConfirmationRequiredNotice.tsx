import { useMutation } from "@tanstack/react-query";
import { type FC, useEffect, useId, useRef, useState } from "react";
import { EmailApi } from "@web/api/email.api";
import { getApiErrorCode, getApiErrorMessage } from "@web/api/util/api.util";

const RATE_LIMIT_COPY =
  "Wait a minute before requesting another confirmation email.";

type EmailConfirmationRequiredNoticeProps = {
  message: string;
};

/**
 * Inline confirmation prompt with a resend button for password accounts that
 * have not confirmed their email yet.
 */
export const EmailConfirmationRequiredNotice: FC<
  EmailConfirmationRequiredNoticeProps
> = ({ message }) => {
  const statusId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [statusText, setStatusText] = useState<string | null>(null);

  const resend = useMutation({
    mutationFn: EmailApi.resendConfirmation,
    onSuccess: (data) => {
      if (data.status === "already_confirmed") {
        setStatusText(
          "Your email is already confirmed. Refresh the page and try again.",
        );
        return;
      }
      setStatusText("Confirmation email sent. Check your inbox.");
    },
    onError: (error) => {
      const code = getApiErrorCode(error);
      if (code === "RATE_LIMITED") {
        setStatusText(getApiErrorMessage(error) ?? RATE_LIMIT_COPY);
        return;
      }
      setStatusText(
        getApiErrorMessage(error) ??
          "Could not send the confirmation email. Try again.",
      );
    },
  });

  useEffect(() => {
    buttonRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div className="flex flex-col gap-2 rounded-md border border-outline bg-surface-muted p-3">
      <p className="text-sm text-text">{message}</p>
      <button
        ref={buttonRef}
        className="c-button c-button-secondary w-fit rounded-full px-4 py-1.5 text-sm"
        disabled={resend.isPending}
        onClick={() => {
          setStatusText(null);
          void resend.mutate();
        }}
        type="button"
      >
        Send confirmation email
      </button>
      <p
        aria-live="polite"
        className="text-sm text-text-muted"
        id={statusId}
        role="status"
      >
        {resend.isPending ? "Sending confirmation email…" : (statusText ?? "")}
      </p>
    </div>
  );
};
