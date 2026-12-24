import { HotkeyManager } from "@tanstack/react-hotkeys";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type PropsWithChildren } from "react";
import { toNormalizedEventQueryData } from "@web/__tests__/utils/event-query-test-data";
import { createMockEvent } from "@web/__tests__/utils/factories/event.factory";
import { editGridEventDraft } from "@web/events/grid-event-draft.adapter";
import { eventQueryKeys } from "@web/events/queries/event.query.keys";
import { draftActions } from "@web/events/stores/draft.store";
import { clearAppLockReasons } from "@web/shortcuts/app-lock";
import { clearFloatingLayerReasons } from "@web/shortcuts/floating-layer";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from "bun:test";

const copyMeetingLinkUrl = mock(async (_url: string) => true);
mock.module("@web/views/Forms/EventForm/conference-link.util", () => ({
  copyMeetingLinkUrl,
}));

const { useEventLinkShortcuts } = await import(
  "@web/shortcuts/event-links/useEventLinkShortcuts"
);

const EVENT_ID = "aaaaaaaaaaaaaaaaaaaaaaaa";

const eventWith = (description: string, conferenceUrl?: string) =>
  createMockEvent({
    id: EVENT_ID as never,
    content: {
      kind: "details",
      title: "Standup",
      description,
      ...(conferenceUrl
        ? { conference: { url: conferenceUrl, label: "Google Meet" } }
        : {}),
    },
  });

const cacheEvent = (queryClient: QueryClient, description: string) =>
  queryClient.setQueryData(
    eventQueryKeys.week({
      source: "local",
      start: "2026-07-01T00:00:00.000Z",
      end: "2026-07-08T00:00:00.000Z",
    }),
    toNormalizedEventQueryData([eventWith(description)]),
  );

const addEventCard = () => {
  const card = document.createElement("div");
  card.setAttribute("data-week-interaction-event-id", EVENT_ID);
  card.setAttribute("data-week-interaction-event-type", "timed");
  card.tabIndex = 0;
  document.body.appendChild(card);
  return card;
};

describe("useEventLinkShortcuts", () => {
  let queryClient: QueryClient;
  let openSpy: ReturnType<typeof spyOn>;

  beforeEach(() => {
    HotkeyManager.resetInstance();
    clearAppLockReasons();
    clearFloatingLayerReasons();
    draftActions.discard();
    document.body.innerHTML = "";
    queryClient = new QueryClient();
    copyMeetingLinkUrl.mockClear();
    openSpy = spyOn(window, "open").mockImplementation(() => null);
  });

  afterEach(() => {
    openSpy.mockRestore();
    draftActions.discard();
    document.body.innerHTML = "";
  });

  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );

  it("opens the focused grid event's first link", async () => {
    cacheEvent(queryClient, "Join https://zoom.us/j/42 today");
    renderHook(() => useEventLinkShortcuts(), { wrapper });
    addEventCard().focus();

    await userEvent.keyboard("{Control>}{Shift>}O{/Shift}{/Control}");

    expect(openSpy).toHaveBeenCalledWith(
      "https://zoom.us/j/42",
      "_blank",
      "noopener,noreferrer",
    );
  });

  it("copies the open form's meeting link before description links", async () => {
    const draft = editGridEventDraft(
      eventWith("https://example.com/doc", "https://meet.google.com/abc"),
    );
    if (!draft) throw new Error("expected an edit draft");
    draftActions.startGridDraft({ activity: "keyboardEdit", draft });
    renderHook(() => useEventLinkShortcuts(), { wrapper });

    await userEvent.keyboard("{Control>}{Shift>}L{/Shift}{/Control}");

    expect(copyMeetingLinkUrl).toHaveBeenCalledWith(
      "https://meet.google.com/abc",
    );
  });

  it("uses a link added to the open form before it is saved", async () => {
    const draft = editGridEventDraft(eventWith(""));
    if (!draft) throw new Error("expected an edit draft");
    draft.values.description =
      '<p><a href="https://zoom.us/j/7">https://zoom.us/j/7</a></p>';
    draftActions.startGridDraft({ activity: "keyboardEdit", draft });
    renderHook(() => useEventLinkShortcuts(), { wrapper });

    await userEvent.keyboard("{Control>}{Shift>}O{/Shift}{/Control}");

    expect(openSpy).toHaveBeenCalledWith(
      "https://zoom.us/j/7",
      "_blank",
      "noopener,noreferrer",
    );
  });

  it("does nothing when the event has no link", async () => {
    cacheEvent(queryClient, "No links here");
    renderHook(() => useEventLinkShortcuts(), { wrapper });
    addEventCard().focus();

    await userEvent.keyboard("{Control>}{Shift>}O{/Shift}{/Control}");
    await userEvent.keyboard("{Control>}{Shift>}L{/Shift}{/Control}");

    expect(openSpy).not.toHaveBeenCalled();
    expect(copyMeetingLinkUrl).not.toHaveBeenCalled();
  });
});
