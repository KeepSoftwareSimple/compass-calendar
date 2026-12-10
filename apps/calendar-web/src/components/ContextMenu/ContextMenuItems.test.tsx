import { QueryClient } from "@tanstack/react-query";
import { fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type ReactElement } from "react";
import {
  type Calendar,
  getCalendarCapabilities,
} from "@core/types/calendar.contracts";
import { CalendarIdSchema, EventIdSchema } from "@core/types/domain-primitives";
import { EventScheduleSchema } from "@core/types/event.contracts";
import { EventColorSlotSchema } from "@core/types/event-color.contracts";
import { createMockStandaloneEvent } from "@core/util/test/ccal.event.factory";
import { render, screen, within } from "@web/__tests__/__mocks__/mock.render";
import { createTestToastPort } from "@web/__tests__/helpers/web-test-seams";
import {
  seedPendingEventMutations,
  toNormalizedEventQueryData,
} from "@web/__tests__/utils/event-query-test-data";
import { createMockEvent } from "@web/__tests__/utils/factories/event.factory";
import { seedHiddenEventIds } from "@web/__tests__/utils/hidden-events-test-data";
import * as Track from "@web/auth/posthog/track";
import { calendarQueryKeys } from "@web/calendars/calendar.query";
import { ID_CONTEXT_MENU_ITEMS } from "@web/common/constants/web.constants";
import { type GridEvent } from "@web/common/types/web.event.types";
import { getGridCardTimesLabel } from "@web/common/utils/datetime/web.date.util";
import { gridEventDefaultPosition } from "@web/common/utils/event/event.util";
import { createObjectIdString } from "@web/common/utils/id/object-id.util";
import { CONTEXT_MENU_KEYBOARD_ONLY_TOAST_ID } from "@web/common/utils/toast/context-menu-keyboard-only.toast";
import { registerToastPort } from "@web/common/utils/toast/toast.port";
import { editGridEventDraft } from "@web/events/grid-event-draft.adapter";
import { eventQueryKeys } from "@web/events/queries/event.query.keys";
import {
  selectIsEventFormOpen,
  useDraftStore,
} from "@web/events/stores/draft.store";
import { beforeEach, describe, expect, it, mock, spyOn } from "bun:test";

const mockClose = mock();

const EVENT_ID = "aaaaaaaaaaaaaaaaaaaaaaaa";

const createMockGridEvent = (overrides: Partial<GridEvent> = {}): GridEvent => {
  const standaloneEvent = createMockStandaloneEvent();
  return {
    ...standaloneEvent,
    _id: EVENT_ID,
    position: gridEventDefaultPosition,
    ...overrides,
  } as GridEvent;
};

const createSourceEvent = (event: GridEvent) =>
  createMockEvent({
    id: EventIdSchema.parse(event._id ?? EVENT_ID),
    content: {
      kind: "details",
      title: event.title ?? "",
      description: event.description ?? "",
    },
    schedule: EventScheduleSchema.parse({
      kind: "timed",
      start: "2026-05-20T09:00:00.000Z",
      end: "2026-05-20T10:00:00.000Z",
      timeZone: "UTC",
    }),
  });

// GridContextMenuWrapper.tsx (the real right-click flow) already pushes a
// GridEventDraft into the store's `gridDraft` field before ContextMenuItems
// mounts; seed the same field so edit can open the store-owned form.
const seedGridDraftForEvent = (event: GridEvent) => {
  const draft = editGridEventDraft(createSourceEvent(event));
  useDraftStore.setState({ gridDraft: draft });
};

const { ContextMenuItems } =
  require("./ContextMenuItems") as typeof import("./ContextMenuItems");

const renderWithTheme = (
  ui: ReactElement,
  {
    pendingEventIds = [],
    calendars,
    event,
    hiddenEventIds,
  }: {
    pendingEventIds?: string[];
    calendars?: Calendar[];
    event?: GridEvent;
    hiddenEventIds?: readonly string[];
  } = {},
) => {
  const queryClient = new QueryClient();
  seedPendingEventMutations(queryClient, pendingEventIds);
  queryClient.setQueryData(calendarQueryKeys.all, calendars ?? []);
  if (hiddenEventIds) {
    seedHiddenEventIds(queryClient, hiddenEventIds);
  }
  if (event?._id) {
    queryClient.setQueryData(
      eventQueryKeys.week({
        source: "local",
        start: "2026-05-18T00:00:00.000Z",
        end: "2026-05-24T23:59:59.999Z",
      }),
      toNormalizedEventQueryData([createSourceEvent(event)]),
    );
  }

  return {
    ...render(ui, { queryClient }),
    queryClient,
  };
};

describe("ContextMenuItems", () => {
  const { port: toastPort, mocks: toastMocks } = createTestToastPort();

  beforeEach(() => {
    mockClose.mockClear();
    toastMocks.toast.mockClear();
    toastMocks.update.mockClear();
    registerToastPort(toastPort);
    useDraftStore.setState({ gridDraft: null, status: null });
  });

  it("should render menu items", () => {
    const event = createMockGridEvent({
      title: "Test Event",
    });

    renderWithTheme(<ContextMenuItems event={event} close={mockClose} />, {
      event,
    });

    expect(screen.getByRole("menuitem", { name: "Edit" })).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Duplicate" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Hide" })).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Delete" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitemradio", { name: "Blue" }),
    ).toBeInTheDocument();
  });

  it("uses background focus styling instead of the global focus ring on rows", () => {
    const event = createMockGridEvent({ title: "Test Event" });

    renderWithTheme(<ContextMenuItems event={event} close={mockClose} />, {
      event,
    });

    const edit = screen.getByRole("menuitem", { name: "Edit" });
    expect(edit.className).toContain("c-context-menu-item");
    expect(edit.className).not.toContain("c-focus-ring");
  });

  it("shows the keyboard shortcut for each read-only menu item", () => {
    const event = createMockGridEvent({
      title: "Test Event",
    });

    renderWithTheme(<ContextMenuItems event={event} close={mockClose} />, {
      event,
    });

    const editButton = screen.getByRole("menuitem", { name: "Edit" });
    expect(within(editButton).getByTestId("enter-icon")).toBeInTheDocument();

    const duplicateButton = screen.getByRole("menuitem", { name: "Duplicate" });
    expect(within(duplicateButton).getByTestId("d-icon")).toBeInTheDocument();

    const deleteButton = screen.getByRole("menuitem", { name: "Delete" });
    expect(within(deleteButton).getByTestId("delete-icon")).toBeInTheDocument();
  });

  it("points a swatch click at E, C instead of changing the color", async () => {
    const user = userEvent.setup();
    const event = createMockGridEvent({
      title: "Test Event",
    });
    const setColor = mock();

    const { ContextMenuItemsView } =
      require("./ContextMenuItems") as typeof import("./ContextMenuItems");

    renderWithTheme(
      <ContextMenuItemsView
        event={event}
        close={mockClose}
        actions={{
          delete: mock(),
          duplicate: mock(),
          edit: mock(),
          setColor,
          toggleHidden: mock(),
        }}
      />,
      { event },
    );

    await user.click(screen.getByRole("menuitemradio", { name: "Coral" }));
    expect(setColor).not.toHaveBeenCalled();
    expect(toastMocks.toast).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        toastId: CONTEXT_MENU_KEYBOARD_ONLY_TOAST_ID,
      }),
    );
    expect(mockClose).toHaveBeenCalled();
  });

  it("applies a color when a swatch is activated from the keyboard", () => {
    const event = createMockGridEvent({ title: "Test Event" });
    const setColor = mock();

    const { ContextMenuItemsView } =
      require("./ContextMenuItems") as typeof import("./ContextMenuItems");

    renderWithTheme(
      <ContextMenuItemsView
        event={event}
        close={mockClose}
        actions={{
          delete: mock(),
          duplicate: mock(),
          edit: mock(),
          setColor,
          toggleHidden: mock(),
        }}
      />,
      { event },
    );

    const coral = screen.getByRole("menuitemradio", { name: "Coral" });
    fireEvent.click(coral, { detail: 0 });
    expect(setColor).toHaveBeenCalledWith("coral");
    expect(mockClose).toHaveBeenCalled();
    expect(toastMocks.toast).not.toHaveBeenCalled();
  });

  it("picks a color by digit from the swatch strip and closes", () => {
    const event = createMockGridEvent({ title: "Test Event" });
    const setColor = mock();

    const { ContextMenuItemsView } =
      require("./ContextMenuItems") as typeof import("./ContextMenuItems");

    renderWithTheme(
      <ContextMenuItemsView
        event={event}
        close={mockClose}
        actions={{
          delete: mock(),
          duplicate: mock(),
          edit: mock(),
          setColor,
          toggleHidden: mock(),
        }}
      />,
      { event },
    );

    // The pick is index-based off the fieldset, not target-relative - firing
    // on "Coral" still picks index 0 ("Calendar default").
    const anyFocusedSwatch = screen.getByRole("menuitemradio", {
      name: "Coral",
    });
    fireEvent.keyDown(anyFocusedSwatch, { code: "Digit1", key: "1" });

    expect(setColor).toHaveBeenCalledWith(null);
    expect(mockClose).toHaveBeenCalled();
  });

  it("shows the event time for a timed event, but not for all-day", () => {
    const { ContextMenuItemsView } =
      require("./ContextMenuItems") as typeof import("./ContextMenuItems");
    const actions = {
      delete: mock(),
      duplicate: mock(),
      edit: mock(),
      setColor: mock(),
      toggleHidden: mock(),
    };

    const timed = createMockGridEvent({
      isAllDay: false,
      startDate: "2026-11-19T09:00:00",
      endDate: "2026-11-19T10:30:00",
    });
    const expected = getGridCardTimesLabel(
      timed.startDate,
      timed.endDate,
      timed.timeZone,
    );
    const { unmount } = renderWithTheme(
      <ContextMenuItemsView
        event={timed}
        close={mockClose}
        actions={actions}
      />,
      { event: timed },
    );
    expect(screen.getByText(expected)).toBeInTheDocument();
    unmount();

    const allDay = createMockGridEvent({
      isAllDay: true,
      startDate: "2026-11-19",
      endDate: "2026-11-20",
    });
    renderWithTheme(
      <ContextMenuItemsView
        event={allDay}
        close={mockClose}
        actions={actions}
      />,
      { event: allDay },
    );
    expect(screen.queryByText(expected)).not.toBeInTheDocument();
  });

  it("shows description HTML as plain text", () => {
    const { ContextMenuItemsView } =
      require("./ContextMenuItems") as typeof import("./ContextMenuItems");
    const event = createMockGridEvent({
      description:
        "<ul><li>Kiln: fridge food<br></li><li>Water bottle</li></ul>",
    });
    renderWithTheme(
      <ContextMenuItemsView
        event={event}
        close={mockClose}
        actions={{
          delete: mock(),
          duplicate: mock(),
          edit: mock(),
          setColor: mock(),
          toggleHidden: mock(),
        }}
      />,
      { event },
    );
    expect(
      screen.getByText("Kiln: fridge food Water bottle"),
    ).toBeInTheDocument();
  });

  it("shows the event location and description when present", () => {
    const { ContextMenuItemsView } =
      require("./ContextMenuItems") as typeof import("./ContextMenuItems");
    const event = createMockGridEvent({
      location: "Room 4",
      description: "Quarterly planning",
    });
    renderWithTheme(
      <ContextMenuItemsView
        event={event}
        close={mockClose}
        actions={{
          delete: mock(),
          duplicate: mock(),
          edit: mock(),
          setColor: mock(),
          toggleHidden: mock(),
        }}
      />,
      { event },
    );
    expect(screen.getByText("Room 4")).toBeInTheDocument();
    expect(screen.getByText("Quarterly planning")).toBeInTheDocument();
  });

  it("offers Open location only when the event has a location", () => {
    const openSpy = spyOn(window, "open").mockImplementation(() => null);
    const event = createMockGridEvent({ location: "Room 4" });
    const { unmount } = renderWithTheme(
      <ContextMenuItems event={event} close={mockClose} />,
      { event },
    );

    const openLocation = screen.getByRole("menuitem", {
      name: "Open location",
    });
    expect(within(openLocation).getByTestId("m-icon")).toBeInTheDocument();
    fireEvent.click(openLocation, { detail: 0 });
    expect(openSpy).toHaveBeenCalledWith(
      "https://www.google.com/maps/search/?api=1&query=Room%204",
      "_blank",
      "noopener,noreferrer",
    );
    openSpy.mockRestore();
    unmount();

    const noLocation = createMockGridEvent({ location: "  " });
    renderWithTheme(<ContextMenuItems event={noLocation} close={mockClose} />, {
      event: noLocation,
    });
    expect(
      screen.queryByRole("menuitem", { name: "Open location" }),
    ).not.toBeInTheDocument();
  });

  it("picks a color by digit while focus is on a menu action", () => {
    const event = createMockGridEvent({ title: "Test Event" });
    const setColor = mock();

    const { ContextMenuItemsView } =
      require("./ContextMenuItems") as typeof import("./ContextMenuItems");

    renderWithTheme(
      <ContextMenuItemsView
        event={event}
        close={mockClose}
        actions={{
          delete: mock(),
          duplicate: mock(),
          edit: mock(),
          setColor,
          toggleHidden: mock(),
        }}
      />,
      { event },
    );

    fireEvent.keyDown(screen.getByRole("menuitem", { name: /Edit/ }), {
      code: "Digit2",
      key: "2",
    });

    expect(setColor).toHaveBeenCalledWith(EventColorSlotSchema.options[0]);
    expect(mockClose).toHaveBeenCalled();
  });

  it("records edit-pick-by-number when a digit picks a color", () => {
    const track = spyOn(Track, "track");
    const event = createMockGridEvent({ title: "Test Event" });

    const { ContextMenuItemsView } =
      require("./ContextMenuItems") as typeof import("./ContextMenuItems");

    renderWithTheme(
      <ContextMenuItemsView
        event={event}
        close={mockClose}
        actions={{
          delete: mock(),
          duplicate: mock(),
          edit: mock(),
          setColor: mock(),
          toggleHidden: mock(),
        }}
      />,
      { event },
    );

    fireEvent.keyDown(screen.getByRole("menuitemradio", { name: "Coral" }), {
      code: "Digit1",
      key: "1",
    });

    const recorded = track.mock.calls.filter(
      ([name, props]) =>
        name === "shortcut_invoked" &&
        (props as { shortcut_id?: string }).shortcut_id ===
          "edit-pick-by-number",
    );
    expect(recorded).toHaveLength(1);
    track.mockRestore();
  });

  it("still runs Edit when the focused item is activated from the keyboard", () => {
    // A real click reports a positive `event.detail`; Enter/Space on a
    // focused button reports 0. Arrow-key navigation into the menu plus
    // Enter is a legitimate keyboard path (e2e: calendar-experience.spec.ts
    // "a read-only event opens as a read-only form"), so it must still run
    // the action rather than showing the mouse-only toast.
    const event = createMockGridEvent({ title: "Test Event" });
    seedGridDraftForEvent(event);

    renderWithTheme(<ContextMenuItems event={event} close={mockClose} />, {
      event,
    });

    const editButton = screen.getByRole("menuitem", { name: "Edit" });
    fireEvent.click(editButton, { detail: 0 });

    expect(selectIsEventFormOpen(useDraftStore.getState())).toBe(true);
    expect(toastMocks.toast).not.toHaveBeenCalled();
    expect(mockClose).toHaveBeenCalled();
  });

  it("points Edit at its shortcut instead of opening the form", async () => {
    const user = userEvent.setup();
    const event = createMockGridEvent({
      title: "Test Event",
    });
    seedGridDraftForEvent(event);

    renderWithTheme(<ContextMenuItems event={event} close={mockClose} />, {
      event,
    });

    const editButton = screen.getByRole("menuitem", { name: "Edit" });
    await user.click(editButton);

    expect(selectIsEventFormOpen(useDraftStore.getState())).toBe(false);
    expect(toastMocks.toast).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        toastId: CONTEXT_MENU_KEYBOARD_ONLY_TOAST_ID,
      }),
    );
    expect(mockClose).toHaveBeenCalled();
  });

  it("points Delete at its shortcut instead of deleting the event", async () => {
    const user = userEvent.setup();
    const event = createMockGridEvent({
      title: "Pending Event",
    });

    const { queryClient } = renderWithTheme(
      <ContextMenuItems event={event} close={mockClose} />,
      {
        pendingEventIds: [EVENT_ID],
        event,
      },
    );

    const deleteButton = screen.getByRole("menuitem", { name: "Delete" });
    expect(deleteButton).not.toBeDisabled();
    await user.click(deleteButton);

    expect(toastMocks.toast).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        toastId: CONTEXT_MENU_KEYBOARD_ONLY_TOAST_ID,
      }),
    );
    expect(
      queryClient
        .getMutationCache()
        .getAll()
        .some((mutation) => mutation.options.mutationKey?.[2] === "delete"),
    ).toBe(false);
    expect(mockClose).toHaveBeenCalled();
  });

  it("points Duplicate at its shortcut instead of duplicating the event", async () => {
    const user = userEvent.setup();
    const event = createMockGridEvent({
      title: "Pending Event",
    });

    renderWithTheme(<ContextMenuItems event={event} close={mockClose} />, {
      pendingEventIds: [EVENT_ID],
      event,
    });

    const duplicateButton = screen.getByRole("menuitem", { name: "Duplicate" });
    await user.click(duplicateButton);

    expect(toastMocks.toast).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        toastId: CONTEXT_MENU_KEYBOARD_ONLY_TOAST_ID,
      }),
    );
    expect(useDraftStore.getState().gridDraft?.kind).not.toBe("create");
    expect(mockClose).toHaveBeenCalled();
  });

  it("does not apply a wait cursor to actions while pending", () => {
    const event = createMockGridEvent({
      title: "Pending Event",
    });

    renderWithTheme(<ContextMenuItems event={event} close={mockClose} />, {
      pendingEventIds: [EVENT_ID],
      event,
    });

    const deleteButton = screen.getByRole("menuitem", { name: "Delete" });
    expect(deleteButton).not.toBeDisabled();
    expect(deleteButton).not.toHaveStyle({ cursor: "wait" });
  });
});

// packet 08 step 8: read-only (unwritable calendar or busy content) events
// can be inspected but never mutated - the menu drops straight to that
// smaller surface (View, Duplicate) instead of disabling the hidden items.
describe("ContextMenuItems read-only gate", () => {
  const makeCalendar = (overrides: Partial<Calendar> = {}): Calendar => ({
    id: CalendarIdSchema.parse(createObjectIdString()),
    name: "Shared calendar",
    description: "",
    timeZone: null,
    foregroundColor: "#000000",
    backgroundColor: "#3b82f6",
    provider: "google",
    access: "reader",
    capabilities: getCalendarCapabilities("reader"),
    isPrimary: false,
    isVisible: true,
    isActive: true,
    ...overrides,
  });

  beforeEach(() => {
    mockClose.mockClear();
    useDraftStore.setState({ gridDraft: null, status: null });
  });

  it("shows View (not Edit), hides Delete, but keeps Duplicate for a read-only-calendar event", () => {
    const readOnlyCalendar = makeCalendar();
    const event = createMockGridEvent({
      title: "Shared event",
      calendarId: readOnlyCalendar.id,
    });

    renderWithTheme(<ContextMenuItems event={event} close={mockClose} />, {
      calendars: [readOnlyCalendar],
      event,
    });

    expect(screen.getByRole("menuitem", { name: "View" })).toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: "Edit" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Duplicate" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Hide" })).toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: "Delete" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("menuitemradio", { name: "Blue" }),
    ).not.toBeInTheDocument();
  });

  it("treats a busy event as read-only even on a writable calendar", () => {
    const writableCalendar = makeCalendar({
      access: "owner",
      capabilities: getCalendarCapabilities("owner"),
    });
    const event = createMockGridEvent({
      title: "",
      calendarId: writableCalendar.id,
      isBusy: true,
    });

    renderWithTheme(<ContextMenuItems event={event} close={mockClose} />, {
      calendars: [writableCalendar],
      event,
    });

    expect(screen.getByRole("menuitem", { name: "View" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Hide" })).toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: "Delete" }),
    ).not.toBeInTheDocument();
  });

  it("keeps the full menu (Edit, Delete) for a writable-calendar event", () => {
    const writableCalendar = makeCalendar({
      access: "owner",
      capabilities: getCalendarCapabilities("owner"),
    });
    const event = createMockGridEvent({
      title: "My event",
      calendarId: writableCalendar.id,
    });

    renderWithTheme(<ContextMenuItems event={event} close={mockClose} />, {
      calendars: [writableCalendar],
      event,
    });

    expect(screen.getByRole("menuitem", { name: "Edit" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Hide" })).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Delete" }),
    ).toBeInTheDocument();
  });
});

describe("ContextMenuItems hide event", () => {
  const mockToggleHidden = mock();
  const { port: toastPort, mocks: hideToastMocks } = createTestToastPort();

  beforeEach(() => {
    mockClose.mockClear();
    mockToggleHidden.mockClear();
    registerToastPort(toastPort);
    hideToastMocks.toast.mockClear();
    useDraftStore.setState({ gridDraft: null, status: null });
  });

  const renderView = (event: GridEvent) => {
    const { ContextMenuItemsView } =
      require("./ContextMenuItems") as typeof import("./ContextMenuItems");

    return renderWithTheme(
      <ContextMenuItemsView
        event={event}
        close={mockClose}
        actions={{
          delete: mock(),
          duplicate: mock(),
          edit: mock(),
          setColor: mock(),
          toggleHidden: mockToggleHidden,
        }}
      />,
      { event },
    );
  };

  it("keeps menuitem accessible names free of the x keycap", () => {
    const event = createMockGridEvent({ title: "Test Event" });
    renderWithTheme(<ContextMenuItems event={event} close={mockClose} />, {
      event,
    });

    expect(screen.getByRole("menuitem", { name: "Edit" })).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Duplicate" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Hide" })).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Delete" }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("menuitem")).toHaveLength(4);
  });

  it("labels the item Show event when the id is already hidden", () => {
    const event = createMockGridEvent({ title: "Hidden Event" });
    renderWithTheme(<ContextMenuItems event={event} close={mockClose} />, {
      event,
      hiddenEventIds: [EVENT_ID],
    });

    expect(screen.getByRole("menuitem", { name: "Show" })).toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: "Hide" }),
    ).not.toBeInTheDocument();
  });

  it("points Hide at x on a pointer click and keeps the event visible", async () => {
    const user = userEvent.setup();
    const event = createMockGridEvent({ title: "Test Event" });
    renderView(event);

    await user.click(screen.getByRole("menuitem", { name: "Hide" }));
    expect(mockToggleHidden).not.toHaveBeenCalled();
    expect(hideToastMocks.toast).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        toastId: CONTEXT_MENU_KEYBOARD_ONLY_TOAST_ID,
      }),
    );
    expect(mockClose).toHaveBeenCalledTimes(1);
  });

  it("hides from Enter on the Hide item and from x, then closes", () => {
    const event = createMockGridEvent({ title: "Test Event" });
    renderView(event);

    const hideButton = screen.getByRole("menuitem", { name: "Hide" });
    fireEvent.click(hideButton, { detail: 0 });
    expect(mockToggleHidden).toHaveBeenCalledTimes(1);
    expect(mockClose).toHaveBeenCalledTimes(1);
    expect(hideToastMocks.toast).not.toHaveBeenCalled();

    mockToggleHidden.mockClear();
    mockClose.mockClear();
    renderView(event);

    fireEvent.keyDown(document.getElementById(ID_CONTEXT_MENU_ITEMS)!, {
      key: "x",
    });
    expect(mockToggleHidden).toHaveBeenCalledTimes(1);
    expect(mockClose).toHaveBeenCalledTimes(1);
  });

  it("discards the grid draft when hiding from Enter on Hide", () => {
    const event = createMockGridEvent({ title: "Test Event" });
    seedGridDraftForEvent(event);
    expect(useDraftStore.getState().gridDraft).not.toBeNull();

    renderWithTheme(<ContextMenuItems event={event} close={mockClose} />, {
      event,
    });

    fireEvent.click(screen.getByRole("menuitem", { name: "Hide" }), {
      detail: 0,
    });
    expect(useDraftStore.getState().gridDraft).toBeNull();
    expect(mockClose).toHaveBeenCalled();
  });

  it("discards the grid draft when hiding with x", () => {
    const event = createMockGridEvent({ title: "Test Event" });
    seedGridDraftForEvent(event);
    expect(useDraftStore.getState().gridDraft).not.toBeNull();

    renderWithTheme(<ContextMenuItems event={event} close={mockClose} />, {
      event,
    });

    fireEvent.keyDown(document.getElementById(ID_CONTEXT_MENU_ITEMS)!, {
      key: "x",
    });
    expect(useDraftStore.getState().gridDraft).toBeNull();
    expect(mockClose).toHaveBeenCalled();
  });
});
