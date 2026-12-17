import { EMAIL_CONFIRMATION_REQUIRED_CODE } from "@core/types/email-lifecycle.contracts";
import { type ApiResponse } from "@web/api/api.types";
import { createApiError } from "@web/api/util/api.util";
import { isEmailConfirmationRequiredError } from "@web/auth/email-confirmation-required.util";
import { describe, expect, it } from "bun:test";

const apiErrorWithBody = (status: number, data: unknown) =>
  createApiError({ method: "GET", url: "/test" }, {
    config: {},
    data,
    headers: new Headers(),
    status,
    statusText: "Error",
  } as ApiResponse<unknown>);

describe("isEmailConfirmationRequiredError", () => {
  it("matches the dedicated API code", () => {
    const error = apiErrorWithBody(403, {
      code: EMAIL_CONFIRMATION_REQUIRED_CODE,
      message: "Verify your email to publish your meeting link",
    });
    expect(isEmailConfirmationRequiredError(error)).toBe(true);
  });

  it("matches legacy BILLING_REQUIRED booking copy", () => {
    const error = apiErrorWithBody(403, {
      code: "BILLING_REQUIRED",
      message: "Verify your email to publish your meeting link",
    });
    expect(isEmailConfirmationRequiredError(error)).toBe(true);
  });

  it("does not treat real billing refusals as email confirmation", () => {
    const error = apiErrorWithBody(403, {
      code: "BILLING_REQUIRED",
      message: "A paid subscription is required to make changes",
    });
    expect(isEmailConfirmationRequiredError(error)).toBe(false);
  });

  it("matches a legacy trial refusal that carried no code", () => {
    const error = apiErrorWithBody(403, {
      error:
        "Confirm your email before starting a free trial. Then return here and try again.",
    });
    expect(isEmailConfirmationRequiredError(error)).toBe(true);
  });

  it("does not match an unrelated error without a code", () => {
    const error = apiErrorWithBody(500, { error: "Something went wrong" });
    expect(isEmailConfirmationRequiredError(error)).toBe(false);
  });
});
