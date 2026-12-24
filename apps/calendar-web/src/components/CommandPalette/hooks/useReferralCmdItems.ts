import { GiftIcon } from "@phosphor-icons/react/dist/csr/Gift";
import { useQueryClient } from "@tanstack/react-query";
import { BaseApi } from "@web/api/base/base.api";
import { useSession } from "@web/auth/compass/session/useSession";
import { track } from "@web/auth/posthog/track";
import { useStripePublishableKey } from "@web/billing/billing.query";
import { copyTextFrom } from "@web/common/utils/clipboard/clipboard.util";
import { showStatusToast } from "@web/common/utils/toast/status-toast.util";
import { type CommandItem } from "@web/components/CommandPalette/command-palette.types";
import {
  REFERRAL_COPIED_TOAST,
  REFERRAL_COPY_FAILED_TOAST,
} from "@web/referral/referral.copy";

const REFERRAL_TOAST_ID = "referral-link-copied";

/** "Refer a friend" copies the account's invite link in one keystroke. */
export function useReferralCmdItems(): CommandItem[] {
  const { authenticated } = useSession();
  const publishableKey = useStripePublishableKey();
  const queryClient = useQueryClient();

  if (!authenticated || !publishableKey) return [];

  return [
    {
      id: "refer-a-friend",
      label: "Refer a friend",
      icon: GiftIcon,
      keywords: ["referral", "invite", "share", "friend", "free month"],
      onClick: () => {
        void (async () => {
          const urlPromise = queryClient.fetchQuery({
            queryKey: ["billing", "referral"] as const,
            staleTime: 60_000,
            retry: false,
            queryFn: async () => {
              const response = await BaseApi.get<{ url: string }>(
                `/billing/referral`,
              );
              const inviteUrl = response.data?.url;
              if (typeof inviteUrl !== "string" || inviteUrl.length === 0) {
                throw new Error("Referral summary missing url");
              }
              return inviteUrl;
            },
          });
          const didCopy = await copyTextFrom(urlPromise);
          if (didCopy) track("referral_link_copied", { surface: "palette" });
          showStatusToast(
            REFERRAL_TOAST_ID,
            didCopy ? REFERRAL_COPIED_TOAST : REFERRAL_COPY_FAILED_TOAST,
          );
        })();
      },
    },
  ];
}
