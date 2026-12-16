import {
  authorizationScopes,
  hasScope,
  mintRequiredResourceScopes,
  mintRequiresSmokeCalendar,
  parseArgs,
  pickSmokeCalendar,
} from "@scripts/commands/microsoft-mint-refresh-token";
import { type DiscoveredCalendar } from "@sync/providers/provider-calendar.port";
import { describe, expect, it } from "bun:test";

function capabilities(canWriteEvents: boolean) {
  return {
    canReadEvents: true,
    canWriteEvents,
    canReadBusy: true,
    canInviteAttendees: canWriteEvents,
  };
}

function calendar(
  overrides: Partial<DiscoveredCalendar> & { displayName: string },
): DiscoveredCalendar {
  return {
    providerCalendarId: `id-${overrides.displayName}`,
    color: null,
    eventLabels: [],
    primary: false,
    active: true,
    accessRole: "owner",
    capabilities: capabilities(true),
    createsGoogleMeet: false,
    ...overrides,
  };
}

describe("microsoft-mint-refresh-token args", () => {
  it("defaults repo to null and environment to provider-smoke", () => {
    expect(parseArgs([])).toEqual({
      repo: null,
      environment: "provider-smoke",
      redirectUri: "http://localhost:3010/sync/microsoft",
      printOnly: false,
      scopes: null,
    });
  });

  it("reads every flag", () => {
    expect(
      parseArgs([
        "--repo",
        "acme/app",
        "--env",
        "smoke",
        "--redirect-uri",
        "http://localhost:9080/auth/microsoft/callback",
        "--print-only",
        "--scopes",
        "Mail.Read,User.Read",
      ]),
    ).toEqual({
      repo: "acme/app",
      environment: "smoke",
      redirectUri: "http://localhost:9080/auth/microsoft/callback",
      printOnly: true,
      scopes: ["Mail.Read", "User.Read"],
    });
  });
});

describe("mint scope helpers", () => {
  const mailMint = parseArgs(["--scopes", "Mail.Read User.Read"]);

  it("adds identity scopes to custom mint scopes", () => {
    expect(authorizationScopes(mailMint)).toEqual([
      "openid",
      "profile",
      "email",
      "offline_access",
      "Mail.Read",
      "User.Read",
    ]);
  });

  it("skips the smoke calendar setup for mail-only mints", () => {
    expect(mintRequiresSmokeCalendar(mailMint)).toBe(false);
    expect(mintRequiresSmokeCalendar(parseArgs([]))).toBe(true);
  });

  it("verifies requested resource scopes", () => {
    expect(mintRequiredResourceScopes(mailMint)).toEqual([
      "Mail.Read",
      "User.Read",
    ]);
    expect(mintRequiredResourceScopes(parseArgs([]))).toEqual([
      "Calendars.ReadWrite",
    ]);
  });
});

describe("pickSmokeCalendar", () => {
  it("picks only a writable, active calendar named compass-smoke", () => {
    const calendars = [
      calendar({ displayName: "Calendar" }),
      calendar({
        displayName: "compass-smoke",
        capabilities: capabilities(false),
      }),
      calendar({ displayName: "compass-smoke", active: false }),
      calendar({ displayName: "compass-smoke", providerCalendarId: "good" }),
    ];
    expect(pickSmokeCalendar(calendars)?.providerCalendarId).toBe("good");
    expect(pickSmokeCalendar([calendar({ displayName: "Work" })])).toBe(
      undefined,
    );
  });
});

describe("hasScope", () => {
  it("accepts bare and resource-prefixed scopes without matching suffixes", () => {
    expect(hasScope(["Calendars.ReadWrite"], "Calendars.ReadWrite")).toBe(true);
    expect(
      hasScope(
        ["https://graph.microsoft.com/Calendars.ReadWrite"],
        "Calendars.ReadWrite",
      ),
    ).toBe(true);
    expect(hasScope(["Calendars.Read"], "Calendars.ReadWrite")).toBe(false);
    expect(
      hasScope(["Calendars.ReadWrite.Shared"], "Calendars.ReadWrite"),
    ).toBe(false);
  });
});
