import { type SyncConnectionSummary } from "@core/types/user.types";
import { eventGridFirstImportFlags } from "@web/grid/event-grid-import-overlay";
import { describe, expect, it } from "bun:test";

const firstImport: SyncConnectionSummary = {
  id: "c1",
  state: "importing",
  stateReason: null,
  lastSyncedAt: null,
  lastHealthyAt: null,
  accountEmail: "a@example.com",
  connectionState: "IMPORTING",
  canSuggestContacts: false,
};

const established: SyncConnectionSummary = {
  ...firstImport,
  lastHealthyAt: "2026-09-01T00:00:00.000Z",
};

describe("eventGridFirstImportFlags", () => {
  it("centers the pirate on an empty first import", () => {
    expect(
      eventGridFirstImportFlags({
        connection: firstImport,
        googleState: "IMPORTING",
        hasVisibleEvents: false,
        queryReady: true,
      }),
    ).toEqual({ importProgress: "empty", isImportFailed: false });
  });

  it("does not treat routine catch-up on an established account as a first import", () => {
    expect(
      eventGridFirstImportFlags({
        connection: established,
        googleState: "IMPORTING",
        hasVisibleEvents: false,
        queryReady: true,
      }),
    ).toEqual({ importProgress: null, isImportFailed: false });
  });

  it("keeps a small note up until the whole first import is in", () => {
    for (const queryReady of [true, false]) {
      expect(
        eventGridFirstImportFlags({
          connection: firstImport,
          googleState: "IMPORTING",
          hasVisibleEvents: true,
          queryReady,
        }),
      ).toEqual({ importProgress: "partial", isImportFailed: false });
    }
  });

  it("shows the small note, not the centered pirate, until the query is ready", () => {
    expect(
      eventGridFirstImportFlags({
        connection: firstImport,
        googleState: "IMPORTING",
        hasVisibleEvents: false,
        queryReady: false,
      }),
    ).toEqual({ importProgress: "partial", isImportFailed: false });
  });

  it("shows the failed overlay when the first import never became healthy", () => {
    expect(
      eventGridFirstImportFlags({
        connection: {
          ...firstImport,
          state: "delayed",
          connectionState: "ATTENTION",
        },
        googleState: "ATTENTION",
        hasVisibleEvents: false,
        queryReady: true,
      }),
    ).toEqual({ importProgress: null, isImportFailed: true });
  });
});
