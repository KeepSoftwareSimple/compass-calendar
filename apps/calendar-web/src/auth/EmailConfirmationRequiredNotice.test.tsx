import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type ApiResponse } from "@web/api/api.types";
import { EmailApi } from "@web/api/email.api";
import { createApiError } from "@web/api/util/api.util";
import { EmailConfirmationRequiredNotice } from "@web/auth/EmailConfirmationRequiredNotice";
import { describe, expect, it, spyOn } from "bun:test";

const apiErrorWithBody = (status: number, data: unknown) =>
  createApiError({ method: "POST", url: "/email/confirmation/resend" }, {
    config: {},
    data,
    headers: new Headers(),
    status,
    statusText: "Error",
  } as ApiResponse<unknown>);

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>
    {children}
  </QueryClientProvider>
);

describe("EmailConfirmationRequiredNotice", () => {
  it("sends confirmation mail and announces success", async () => {
    using _resend = spyOn(EmailApi, "resendConfirmation").mockResolvedValue({
      status: "sent",
    });
    const user = userEvent.setup();
    render(
      <EmailConfirmationRequiredNotice message="Confirm your email to publish your meeting link" />,
      { wrapper },
    );

    await user.click(
      screen.getByRole("button", { name: "Send confirmation email" }),
    );

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Confirmation email sent. Check your inbox.",
    );
  });

  it("shows rate-limit copy from the server", async () => {
    using _resend = spyOn(EmailApi, "resendConfirmation").mockRejectedValue(
      apiErrorWithBody(429, {
        code: "RATE_LIMITED",
        message: "Wait a minute before requesting another confirmation email.",
      }),
    );
    const user = userEvent.setup();
    render(<EmailConfirmationRequiredNotice message="Confirm your email" />, {
      wrapper,
    });

    await user.click(
      screen.getByRole("button", { name: "Send confirmation email" }),
    );

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Wait a minute before requesting another confirmation email.",
    );
  });
});
