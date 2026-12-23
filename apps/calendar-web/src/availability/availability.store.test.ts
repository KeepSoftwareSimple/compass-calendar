import { EventIdSchema } from "@core/types/domain-primitives";
import {
  availabilityActions,
  useAvailabilityStore,
} from "@web/availability/availability.store";
import { createObjectIdString } from "@web/common/utils/id/object-id.util";
import {
  createGridEventDraft,
  timedGridSchedule,
} from "@web/events/grid-event-draft.adapter";
import { draftActions, useDraftStore } from "@web/events/stores/draft.store";
import { describe, expect, it } from "bun:test";

const placeDraft = (start: string, end: string) =>
  draftActions.startGridDraft({
    activity: "keyboardPlace",
    draft: createGridEventDraft(
      timedGridSchedule(new Date(start), new Date(end)),
      EventIdSchema.parse(createObjectIdString()),
      null,
    ),
  });

describe("availability store", () => {
  it("merges touching windows", () => {
    availabilityActions.add({
      start: "2027-01-04T16:00:00.000Z",
      end: "2027-01-04T17:00:00.000Z",
    });
    availabilityActions.add({
      start: "2027-01-04T17:00:00.000Z",
      end: "2027-01-04T18:00:00.000Z",
    });
    expect(useAvailabilityStore.getState().windows).toEqual([
      { start: "2027-01-04T16:00:00.000Z", end: "2027-01-04T18:00:00.000Z" },
    ]);
  });

  it("turns Enter on a placed block into an offered time while picking", () => {
    availabilityActions.start();
    placeDraft("2027-01-04T16:00:00.000Z", "2027-01-04T17:00:00.000Z");

    draftActions.setFormOpen(true);

    expect(useDraftStore.getState().gridDraft).toBeNull();
    expect(useAvailabilityStore.getState().windows).toEqual([
      { start: "2027-01-04T16:00:00.000Z", end: "2027-01-04T17:00:00.000Z" },
    ]);
  });

  it("opens the event form as usual when not picking", () => {
    placeDraft("2027-01-04T16:00:00.000Z", "2027-01-04T17:00:00.000Z");

    draftActions.setFormOpen(true);

    expect(useDraftStore.getState().status?.isFormOpen).toBe(true);
    expect(useAvailabilityStore.getState().windows).toEqual([]);
  });
});

describe("availability rounds", () => {
  const MONDAY = {
    start: "2027-01-04T16:00:00.000Z",
    end: "2027-01-04T17:00:00.000Z",
  };
  const TUESDAY = {
    start: "2027-01-05T16:00:00.000Z",
    end: "2027-01-05T17:00:00.000Z",
  };

  it("starts fresh after closing, and can bring the last picks back", () => {
    availabilityActions.start();
    availabilityActions.add(MONDAY);
    availabilityActions.stop();

    availabilityActions.start();
    expect(useAvailabilityStore.getState().windows).toEqual([]);

    expect(availabilityActions.restore()).toBe(true);
    expect(useAvailabilityStore.getState().windows).toEqual([MONDAY]);
  });

  it("offers the copied picks to restore next time", () => {
    availabilityActions.start();
    availabilityActions.add(MONDAY);
    availabilityActions.finish();

    availabilityActions.start();
    expect(useAvailabilityStore.getState().windows).toEqual([]);
    expect(useAvailabilityStore.getState().restorable).toEqual([MONDAY]);
  });

  it("keeps the last picks when a round closes with none", () => {
    availabilityActions.start();
    availabilityActions.add(MONDAY);
    availabilityActions.stop();
    availabilityActions.start();
    availabilityActions.stop();

    availabilityActions.start();
    expect(availabilityActions.restore()).toBe(true);
    expect(useAvailabilityStore.getState().windows).toEqual([MONDAY]);
  });

  it("won't restore times that have already started", () => {
    availabilityActions.start();
    availabilityActions.add(MONDAY);
    availabilityActions.stop();
    availabilityActions.start();

    expect(availabilityActions.restore(Date.parse(MONDAY.start))).toBe(false);
    expect(useAvailabilityStore.getState().windows).toEqual([]);
  });

  it("undoes adds and removes in order", () => {
    availabilityActions.start();
    availabilityActions.add(MONDAY);
    availabilityActions.add(TUESDAY);
    availabilityActions.remove(0);
    expect(useAvailabilityStore.getState().windows).toEqual([TUESDAY]);

    expect(availabilityActions.undo()).toBe(true);
    expect(useAvailabilityStore.getState().windows).toEqual([MONDAY, TUESDAY]);
    expect(availabilityActions.undo()).toBe(true);
    expect(useAvailabilityStore.getState().windows).toEqual([MONDAY]);
    expect(availabilityActions.undo()).toBe(true);
    expect(availabilityActions.undo()).toBe(false);
    expect(useAvailabilityStore.getState().windows).toEqual([]);
  });

  it("refuses times that have already started", () => {
    expect(
      availabilityActions.add(MONDAY, Date.parse("2027-01-04T16:30:00.000Z")),
    ).toBe("past");
    expect(useAvailabilityStore.getState().windows).toEqual([]);
  });
});
