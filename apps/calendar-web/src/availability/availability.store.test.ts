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
