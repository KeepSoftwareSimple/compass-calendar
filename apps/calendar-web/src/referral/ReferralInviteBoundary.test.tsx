import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import { type FC, Suspense } from "react";
import { mockModuleForFile } from "@web/__tests__/utils/mock-module.test.util";
import { describe, expect, it } from "bun:test";

let suspendReferral = true;
const SuspendingReferralInvite: FC = () => {
  if (suspendReferral) {
    throw new Promise(() => {});
  }
  return <p>referral-loaded</p>;
};

const actualReferralLazy = await import("@web/referral/ReferralInvite.lazy");
mockModuleForFile("@web/referral/ReferralInvite.lazy", actualReferralLazy, {
  LazyReferralInvite: SuspendingReferralInvite,
});

const { ReferralInviteBoundary } = await import(
  "@web/referral/ReferralInviteBoundary"
);

describe("ReferralInviteBoundary", () => {
  it("keeps sibling content visible while the referral chunk is loading", () => {
    suspendReferral = true;

    render(
      <Suspense fallback={<p>outer-suspense-fallback</p>}>
        <p>Billing plan summary</p>
        <ReferralInviteBoundary surface="billing" />
      </Suspense>,
    );

    expect(screen.getByText("Billing plan summary")).toBeInTheDocument();
    expect(
      screen.queryByText("outer-suspense-fallback"),
    ).not.toBeInTheDocument();
  });
});
