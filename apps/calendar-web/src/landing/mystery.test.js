import { HUMANS } from "@web/landing/mystery";
import { expect, test } from "bun:test";

test("the slop app lists only human contributors", () => {
  for (const [login] of HUMANS) {
    expect(login).not.toMatch(/\[bot\]$|^(dependabot|copilot|claude|cursor)/i);
  }
});
