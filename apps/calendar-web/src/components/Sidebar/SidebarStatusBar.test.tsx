import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type SyncConnectionSummary } from "@core/types/user.types";
import { createStoreWrapper } from "@web/__tests__/render-with-store";
import { seedPendingEventMutations } from "@web/__tests__/utils/event-query-test-data";
import { createMockConnection } from "@web/__tests__/utils/factories/calendar.factory";
import { mockModuleForFile } from "@web/__tests__/utils/mock-module.test.util";
import { type GoogleUiState } from "@web/auth/providers/connect.types";
import { userMetadataActions } from "@web/auth/state/user-metadata.store";
import {
  initialFirstEventPromptState,
  useFirstEventPromptStore,
} from "@web/components/FirstEventPrompt/first-event.store";
import {
  createGridEventDraft,
  timedGridSchedule,
} from "@web/events/grid-event-draft.adapter";
import { draftActions } from "@web/events/stores/draft.store";
import { CALENDAR_VIEW_INTERACTION_ID_ATTRIBUTES } from "@web/grid/interaction/view-event-registry";
import {
  edgeFocusActions,
  initialEdgeFocusState,
  useEdgeFocusStore,
} from "@web/grid/shortcuts/edge-focus.store";
import { KEYBOARD_PLACE_HINT_PARTS } from "@web/grid/shortcuts/KeyboardPlaceIndicator";
import { settingsActions } from "@web/settings/settings.store";
import { quickTimeHintParts } from "@web/shortcuts/quick-time/QuickTimeIndicator";
import { EVENT_JUMP_IDLE_HINT_PARTS } from "@web/shortcuts/shift-hint/EventJumpIndicator";
import {
  eventJumpActions,
  initialEventJumpState,
  useEventJumpStore,
} from "@web/shortcuts/shift-hint/event-jump.store";
import {
  resetEventFormFocusStoreForTests,
  useEventFormFocusStore,
} from "@web/shortcuts/tips/event-form-focus.store";
import {
  getHintPlainText,
  getPartsPlainText,
  getShortcutHint,
} from "@web/shortcuts/tips/shortcut-tips.data";
import { shortcutHintProgressActions } from "@web/shortcuts/tips/shortcut-tips.progress.store";
import { setTipsMuted } from "@web/shortcuts/tips/shortcut-tips-muted.store";
import * as realUsessedegraded from "@web/sse/hooks/useSseDegraded";
import { TIME_TRAVEL_HINT_PARTS } from "@web/timezone/TimeTravelIndicator";
import {
  resetTimeTravelStoreForTests,
  setTimeTravelZone,
} from "@web/timezone/time-travel.store";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from "bun:test";

// mock.module is process-wide and not reliably restorable, so - as in
// AccountSectionHeader.test.tsx - the real hook is captured up front and a
// flag (flipped in afterAll) decides which one runs.
const actualUseConnectGoogle = (
  await import("@web/auth/providers/useConnectProvider")
).useConnectGoogle;
let isConnectGoogleMocked = true;
let googleState: GoogleUiState = "HEALTHY";
let isConnecting = false;
let connection: SyncConnectionSummary | null = null;
mock.module("@web/auth/providers/useConnectProvider", () => ({
  useConnectGoogle: (...args: Parameters<typeof actualUseConnectGoogle>) =>
    isConnectGoogleMocked
      ? {
          commandAction: null,
          connect: mock(),
          connection,
          refresh: mock(),
          isAvailable: true,
          isConnecting,
          isRefreshing: false,
          state: googleState,
        }
      : actualUseConnectGoogle(...args),
}));

// Do not mock.module google.sync.refresh here: process-wide mocks poison
// later/parallel suites (LifeView hung under CI). The real coordinator
// starts idle, which is what these cases need.

let isSseDegraded = false;
let isSseDegradedMocked = true;
const actualUseSseDegraded = (await import("@web/sse/hooks/useSseDegraded"))
  .useSseDegraded;
mockModuleForFile("@web/sse/hooks/useSseDegraded", realUsessedegraded, {
  useSseDegraded: () =>
    isSseDegradedMocked ? isSseDegraded : actualUseSseDegraded(),
});

afterAll(() => {
  isConnectGoogleMocked = false;
  isSseDegradedMocked = false;
});

const seedSidebarConnections = (
  connections: SyncConnectionSummary[],
  _connectionState: GoogleUiState = "HEALTHY",
) => {
  userMetadataActions.set({ connections });
};
const statusBarModuleUrl = new URL(
  `./SidebarStatusBar.tsx?test=${Math.random().toString(36).slice(2)}`,
  import.meta.url,
);
const { SidebarStatusBar } = (await import(
  statusBarModuleUrl.href
)) as typeof import("./SidebarStatusBar");

const seedKeyboardPlaceDraft = () => {
  draftActions.startGridDraft({
    activity: "keyboardPlace",
    draft: createGridEventDraft(
      timedGridSchedule(
        new Date("2026-05-20T09:00:00.000"),
        new Date("2026-05-20T10:00:00.000"),
      ),
    ),
  });
};

const KEYBOARD_PLACE_HINT = getPartsPlainText(KEYBOARD_PLACE_HINT_PARTS);
const TIME_TRAVEL_HINT = getPartsPlainText(TIME_TRAVEL_HINT_PARTS);
const EVENT_JUMP_IDLE_HINT = getPartsPlainText(EVENT_JUMP_IDLE_HINT_PARTS);
const QUICK_TIME_HINT = getPartsPlainText(quickTimeHintParts("11"));
const CREATE_EVENT_HINT = getHintPlainText(getShortcutHint("create-event"));
const FIRST_EVENT_SAVE_HINT = getHintPlainText(
  getShortcutHint("first-event-save"),
);
const PAGE_JUMP_HINT = getHintPlainText(getShortcutHint("page-jump"));
const EVENT_JUMP_HINT = getHintPlainText(getShortcutHint("event-jump"));
const EDIT_SEQUENCE_HINT = getHintPlainText(getShortcutHint("edit-sequence"));

const focusCalendarEvent = () => {
  const card = document.createElement("div");
  card.setAttribute(CALENDAR_VIEW_INTERACTION_ID_ATTRIBUTES[0], "evt-1");
  card.tabIndex = -1;
  document.body.appendChild(card);
  card.focus();
  return card;
};

const getBusySpinner = (status: string | RegExp) =>
  screen.getByRole("button", {
    name:
      typeof status === "string"
        ? `${status} Open account settings`
        : new RegExp(`${status.source}.*Open account settings`),
  });

describe("SidebarStatusBar", () => {
  beforeEach(() => {
    window.history.replaceState({}, "", "/week");
    googleState = "HEALTHY";
    isConnecting = false;
    connection = null;
    userMetadataActions.clear();
    isSseDegraded = false;
    draftActions.discard();
    useEventJumpStore.setState(initialEventJumpState, true);
    useEdgeFocusStore.setState(initialEdgeFocusState, true);
    useFirstEventPromptStore.setState(initialFirstEventPromptState, true);
    resetTimeTravelStoreForTests();
    resetEventFormFocusStoreForTests();
    document.body.innerHTML = "";
  });

  afterEach(() => {
    draftActions.discard();
    useEventJumpStore.setState(initialEventJumpState, true);
    useEdgeFocusStore.setState(initialEdgeFocusState, true);
    useFirstEventPromptStore.setState(initialFirstEventPromptState, true);
    resetTimeTravelStoreForTests();
    resetEventFormFocusStoreForTests();
    document.body.innerHTML = "";
  });

  it("shows a small spinner, not a sentence, while a mutation is pending, so the shortcut hint stays put", () => {
    const { queryClient, wrapper } = createStoreWrapper();
    seedPendingEventMutations(queryClient, ["event-1"]);

    render(<SidebarStatusBar />, { wrapper });

    expect(getBusySpinner("Saving changes…")).toHaveAttribute(
      "title",
      "Saving changes…",
    );
    expect(screen.queryByText("Saving changes…")).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent(CREATE_EVENT_HINT);
  });

  it("opens Settings from the busy spinner", async () => {
    const openSettings = spyOn(settingsActions, "openSettings");
    const { queryClient, wrapper } = createStoreWrapper();
    seedPendingEventMutations(queryClient, ["event-1"]);
    const user = userEvent.setup();

    render(<SidebarStatusBar />, { wrapper });
    await user.click(getBusySpinner("Saving changes…"));

    expect(openSettings).toHaveBeenCalledTimes(1);
    openSettings.mockRestore();
  });

  it("shows a view's own hint in place of the next shortcut", () => {
    const { wrapper } = createStoreWrapper();

    render(
      <SidebarStatusBar viewHint={[{ key: "Enter" }, " open details"]} />,
      { wrapper },
    );

    expect(screen.getByRole("status")).toHaveTextContent("open details");
    expect(screen.queryByText(CREATE_EVENT_HINT)).toBeNull();
  });

  it("keeps a view's own hint visible while a save is in flight", () => {
    const { queryClient, wrapper } = createStoreWrapper();
    seedPendingEventMutations(queryClient, ["event-1"]);

    render(
      <SidebarStatusBar viewHint={[{ key: "Enter" }, " open details"]} />,
      { wrapper },
    );

    expect(screen.getByRole("status")).toHaveTextContent("open details");
    expect(getBusySpinner("Saving changes…")).toBeInTheDocument();
  });

  it("reserves space for the status line when idle, showing the next shortcut", () => {
    const { wrapper } = createStoreWrapper();

    render(<SidebarStatusBar />, { wrapper });

    expect(screen.getByRole("status")).toHaveTextContent(CREATE_EVENT_HINT);
  });

  it("falls through to account settings when sidebar tips are muted", () => {
    setTipsMuted(true);
    const { wrapper } = createStoreWrapper();

    render(<SidebarStatusBar />, { wrapper });

    expect(screen.queryByText(CREATE_EVENT_HINT)).toBeNull();
    expect(
      screen.getByRole("button", { name: "Open account settings" }),
    ).toBeInTheDocument();
  });

  it("wraps the shortcut instead of clipping it, so no hint ends in an ellipsis", () => {
    const { wrapper } = createStoreWrapper();

    render(<SidebarStatusBar />, { wrapper });

    const status = screen.getByRole("status");
    expect(status.className).not.toContain("truncate");
    expect(status.className).toContain("break-words");
    expect(status.className).toContain("text-center");
  });

  it("renders exactly one save status region, regardless of account count", () => {
    const { queryClient, wrapper } = createStoreWrapper();
    seedPendingEventMutations(queryClient, ["event-1"]);

    render(<SidebarStatusBar />, { wrapper });

    const regions = screen.getAllByRole("status");
    expect(regions).toHaveLength(1);
    expect(getBusySpinner("Saving changes…")).toBeInTheDocument();
  });

  it("shows a spinner while a brand-new account's first import runs, so the calendar list below never shifts", () => {
    googleState = "IMPORTING";
    connection = createMockConnection("ahab@pequod.com", {
      state: "importing",
      lastHealthyAt: null,
      connectionState: "IMPORTING",
    });
    seedSidebarConnections([connection], googleState);
    const { wrapper } = createStoreWrapper();

    render(<SidebarStatusBar />, { wrapper });

    expect(getBusySpinner("Adding your calendar…")).toHaveAttribute(
      "title",
      "Adding your calendar…",
    );
    expect(screen.getByRole("status")).toHaveTextContent(CREATE_EVENT_HINT);
  });

  it("stays quiet while an already-established account runs routine catch-up, not just on first import", () => {
    googleState = "IMPORTING";
    connection = createMockConnection("ahab@pequod.com", {
      state: "catchingUp",
      lastSyncedAt: new Date().toISOString(),
      lastHealthyAt: new Date().toISOString(),
      connectionState: "IMPORTING",
    });
    seedSidebarConnections([connection], googleState);
    const { wrapper } = createStoreWrapper();

    render(<SidebarStatusBar />, { wrapper });

    expect(
      screen.queryByRole("button", { name: /Adding your calendar/ }),
    ).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent(CREATE_EVENT_HINT);
  });

  it("shows a spinner, not the Syncing in the background sentence, when catch-up is more than two minutes behind", () => {
    googleState = "IMPORTING";
    connection = createMockConnection("ahab@pequod.com", {
      state: "catchingUp",
      lastSyncedAt: new Date(Date.now() - 15 * 60_000).toISOString(),
      lastHealthyAt: new Date(Date.now() - 15 * 60_000).toISOString(),
      connectionState: "IMPORTING",
    });
    seedSidebarConnections([connection], googleState);
    const { wrapper } = createStoreWrapper();

    render(<SidebarStatusBar />, { wrapper });

    const spinner = getBusySpinner(/Syncing in the background…/);
    expect(spinner.getAttribute("title")).toContain(
      "Syncing in the background…",
    );
    expect(screen.queryByText(/Syncing in the background/)).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent(CREATE_EVENT_HINT);
  });

  it("keeps delayed copy in the footer when a sibling needs reconnect", () => {
    googleState = "RECONNECT_REQUIRED";
    const delayed = createMockConnection("work@example.com", {
      state: "delayed",
      stateReason: "workOverdue",
      connectionState: "ATTENTION",
    });
    const reconnect = createMockConnection("home@example.com", {
      state: "actionRequired",
      stateReason: "authorizationRevoked",
      connectionState: "RECONNECT_REQUIRED",
    });
    seedSidebarConnections([delayed, reconnect], googleState);
    const { wrapper } = createStoreWrapper();

    render(<SidebarStatusBar />, { wrapper });

    expect(screen.getByRole("status")).toHaveTextContent(
      "Google Calendar updates are delayed",
    );
    expect(screen.queryByRole("status")).not.toHaveTextContent(
      "needs reconnecting",
    );
  });

  it("does not repeat reconnect copy in the footer", () => {
    googleState = "RECONNECT_REQUIRED";
    connection = createMockConnection("home@example.com", {
      state: "actionRequired",
      stateReason: "authorizationRevoked",
      connectionState: "RECONNECT_REQUIRED",
    });
    seedSidebarConnections([connection], googleState);
    const { wrapper } = createStoreWrapper();

    render(<SidebarStatusBar />, { wrapper });

    expect(screen.queryByText(/needs reconnecting/)).not.toBeInTheDocument();
  });

  it("shows provider-named delayed copy for delayed workOverdue", () => {
    googleState = "ATTENTION";
    connection = createMockConnection("ahab@pequod.com", {
      state: "delayed",
      stateReason: "workOverdue",
      lastSyncedAt: new Date(Date.now() - 20 * 60_000).toISOString(),
      lastHealthyAt: null,
      connectionState: "ATTENTION",
    });
    seedSidebarConnections([connection], googleState);
    const { wrapper } = createStoreWrapper();

    render(<SidebarStatusBar />, { wrapper });

    expect(screen.getByRole("status")).toHaveTextContent(
      "Google Calendar updates are delayed",
    );
  });

  it("opens Settings when the status bar is activated", async () => {
    const user = userEvent.setup();
    const openSettings = spyOn(settingsActions, "openSettings");
    googleState = "ATTENTION";
    connection = createMockConnection("ahab@pequod.com", {
      state: "delayed",
      stateReason: "workOverdue",
      connectionState: "ATTENTION",
    });
    seedSidebarConnections([connection], googleState);
    const { wrapper } = createStoreWrapper();

    render(<SidebarStatusBar />, { wrapper });
    const settingsButton = screen.getByRole("button", {
      name: "Google Calendar updates are delayed. Open account settings",
    });
    await user.click(settingsButton);

    expect(openSettings).toHaveBeenCalledTimes(1);
    openSettings.mockRestore();
  });

  it("prefers 'Saving changes…' over the Google sync status on the spinner when both are true", () => {
    googleState = "IMPORTING";
    connection = createMockConnection("ahab@pequod.com", {
      state: "importing",
      lastHealthyAt: null,
      connectionState: "IMPORTING",
    });
    seedSidebarConnections([connection], googleState);
    const { queryClient, wrapper } = createStoreWrapper();
    seedPendingEventMutations(queryClient, ["event-1"]);

    render(<SidebarStatusBar />, { wrapper });

    expect(getBusySpinner("Saving changes…")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Adding your calendar/ }),
    ).toBeNull();
  });

  it("shows the next shortcut when the aggregate Google state is healthy", () => {
    googleState = "HEALTHY";
    const { wrapper } = createStoreWrapper();

    render(<SidebarStatusBar />, { wrapper });

    expect(screen.getByRole("status")).toHaveTextContent(CREATE_EVENT_HINT);
  });

  it("shows a live-updates warning when SSE is degraded and sync is otherwise silent", () => {
    googleState = "HEALTHY";
    isSseDegraded = true;
    const { wrapper } = createStoreWrapper();

    render(<SidebarStatusBar />, { wrapper });

    expect(screen.getByRole("status")).toHaveTextContent(
      "Reconnecting live updates…",
    );
  });

  it("does not let the live-updates warning preempt a real sync problem", () => {
    googleState = "ATTENTION";
    isSseDegraded = true;
    connection = createMockConnection("ahab@pequod.com", {
      state: "delayed",
      stateReason: "workOverdue",
      connectionState: "ATTENTION",
    });
    seedSidebarConnections([connection], googleState);
    const { wrapper } = createStoreWrapper();

    render(<SidebarStatusBar />, { wrapper });

    expect(screen.getByRole("status")).toHaveTextContent(
      "Google Calendar updates are delayed",
    );
    expect(screen.queryByText("Reconnecting live updates…")).toBeNull();
  });

  it("keeps the live-updates warning on the line while a save spins at its edge", () => {
    isSseDegraded = true;
    const { queryClient, wrapper } = createStoreWrapper();
    seedPendingEventMutations(queryClient, ["event-1"]);

    render(<SidebarStatusBar />, { wrapper });

    expect(screen.getByRole("status")).toHaveTextContent(
      "Reconnecting live updates…",
    );
    expect(getBusySpinner("Saving changes…")).toBeInTheDocument();
  });

  it("shows Enter to open and Esc to discard while a form-closed keyboardPlace draft exists", () => {
    seedKeyboardPlaceDraft();
    const { wrapper } = createStoreWrapper();

    render(<SidebarStatusBar />, { wrapper });

    expect(screen.getByRole("status")).toHaveTextContent(KEYBOARD_PLACE_HINT);
  });

  it("hides keyboardPlace draft hints on Life view and shows the life shortcut tip", () => {
    useFirstEventPromptStore.setState({ isDone: true }, false);
    window.history.replaceState({}, "", "/life");
    seedKeyboardPlaceDraft();
    const { wrapper } = createStoreWrapper();

    render(<SidebarStatusBar lifeThisWeekEligible />, { wrapper });

    expect(screen.queryByText(KEYBOARD_PLACE_HINT)).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      getHintPlainText(getShortcutHint("life-this-week")),
    );
  });

  it("hides the keyboardPlace hint once the form is open", () => {
    seedKeyboardPlaceDraft();
    draftActions.setFormOpen(true);
    const { wrapper } = createStoreWrapper();

    render(<SidebarStatusBar />, { wrapper });

    expect(screen.queryByText(KEYBOARD_PLACE_HINT)).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(FIRST_EVENT_SAVE_HINT);
  });

  it("shows event-form footer tips in the status bar while focus is inside the open form", () => {
    useFirstEventPromptStore.setState({ isDone: true }, false);
    seedKeyboardPlaceDraft();
    draftActions.setFormOpen(true);
    useEventFormFocusStore.setState(
      { focusInsideForm: true, tabNavigationApplies: true },
      false,
    );
    const { wrapper } = createStoreWrapper();

    render(<SidebarStatusBar />, { wrapper });

    const tips = within(screen.getByTestId("sidebar-status-bar")).getByTestId(
      "event-form-footer-tips",
    );
    expect(tips.textContent).toContain("between fields");
    expect(screen.queryByText(FIRST_EVENT_SAVE_HINT)).not.toBeInTheDocument();
  });

  it("keeps event-form footer tips in the status bar while a save is in flight", () => {
    useFirstEventPromptStore.setState({ isDone: true }, false);
    seedKeyboardPlaceDraft();
    draftActions.setFormOpen(true);
    useEventFormFocusStore.setState(
      { focusInsideForm: true, tabNavigationApplies: true },
      false,
    );
    const { queryClient, wrapper } = createStoreWrapper();
    seedPendingEventMutations(queryClient, ["event-1"]);

    render(<SidebarStatusBar />, { wrapper });

    const tips = within(screen.getByTestId("sidebar-status-bar")).getByTestId(
      "event-form-footer-tips",
    );
    expect(tips.textContent).toContain("between fields");
    expect(screen.queryByText("Saving changes…")).not.toBeInTheDocument();
  });

  it("shows Life tips instead of hidden form tips when an open draft survives on Life", () => {
    useFirstEventPromptStore.setState({ isDone: true }, false);
    window.history.replaceState({}, "", "/life");
    seedKeyboardPlaceDraft();
    draftActions.setFormOpen(true);
    const { wrapper } = createStoreWrapper();

    render(<SidebarStatusBar lifeThisWeekEligible />, { wrapper });

    expect(screen.queryByText(KEYBOARD_PLACE_HINT)).not.toBeInTheDocument();
    expect(screen.getByRole("status")).not.toHaveTextContent(
      FIRST_EVENT_SAVE_HINT,
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      getHintPlainText(getShortcutHint("life-this-week")),
    );
  });

  it("shows hold-Mod after the first event is done and the calendar is idle", () => {
    useFirstEventPromptStore.setState({ isDone: true }, false);
    const { wrapper } = createStoreWrapper();

    render(<SidebarStatusBar />, { wrapper });

    expect(screen.getByRole("status")).toHaveTextContent(PAGE_JUMP_HINT);
  });

  it("advances to the event-jump tip once hold-Mod has been demonstrated", () => {
    useFirstEventPromptStore.setState({ isDone: true }, false);
    shortcutHintProgressActions.demonstrate("page-jump");
    const { wrapper } = createStoreWrapper();

    render(<SidebarStatusBar />, { wrapper });

    expect(screen.getByRole("status")).toHaveTextContent(EVENT_JUMP_HINT);
  });

  it("shows edit-sequence when a calendar event is focused", () => {
    focusCalendarEvent();
    const { wrapper } = createStoreWrapper();

    render(<SidebarStatusBar />, { wrapper });

    expect(screen.getByRole("status")).toHaveTextContent(EDIT_SEQUENCE_HINT);
  });

  it("shows edit-sequence instead of stale month picker hints when a grid event is focused", async () => {
    useFirstEventPromptStore.setState({ isDone: true }, false);
    const { SidebarMonthPickerHintEffect } = await import(
      "@web/shortcuts/tips/useDatePickerSidebarHints"
    );
    const { resetDatePickerHintStoreForTests } = await import(
      "@web/shortcuts/tips/date-picker-hint.store"
    );
    resetDatePickerHintStoreForTests();

    const fieldset = document.createElement("fieldset");
    fieldset.className = "c-month-picker";
    const pickerDay = document.createElement("button");
    fieldset.append(pickerDay);
    document.body.append(fieldset);
    pickerDay.focus();

    const { wrapper } = createStoreWrapper();
    const { rerender } = render(
      <>
        <SidebarMonthPickerHintEffect />
        <SidebarStatusBar />
      </>,
      { wrapper },
    );

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(/back to grid/i);
    });

    const card = focusCalendarEvent();
    rerender(
      <>
        <SidebarMonthPickerHintEffect />
        <SidebarStatusBar />
      </>,
    );

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(EDIT_SEQUENCE_HINT);
    });
    expect(screen.queryByText(/back to grid/i)).not.toBeInTheDocument();
    fieldset.remove();
    card.remove();
    resetDatePickerHintStoreForTests();
  });

  it("yields the next-shortcut hint to event jump", () => {
    eventJumpActions.setActive(true);
    const { wrapper } = createStoreWrapper();

    render(<SidebarStatusBar />, { wrapper });

    expect(screen.getByRole("status")).toHaveTextContent(EVENT_JUMP_IDLE_HINT);
    expect(screen.queryByText(CREATE_EVENT_HINT)).not.toBeInTheDocument();
  });

  it("gives a half-typed time priority over event jump", () => {
    eventJumpActions.setActive(true);
    eventJumpActions.setQuickTimeDigits("11");
    const { wrapper } = createStoreWrapper();

    render(<SidebarStatusBar />, { wrapper });

    expect(screen.getByRole("status")).toHaveTextContent(QUICK_TIME_HINT);
    expect(screen.queryByText(EVENT_JUMP_IDLE_HINT)).not.toBeInTheDocument();
  });

  it("yields the keyboardPlace hint to event jump", () => {
    seedKeyboardPlaceDraft();
    eventJumpActions.setActive(true);
    const { wrapper } = createStoreWrapper();

    render(<SidebarStatusBar />, { wrapper });

    expect(screen.getByRole("status")).toHaveTextContent(EVENT_JUMP_IDLE_HINT);
    expect(screen.queryByText(KEYBOARD_PLACE_HINT)).not.toBeInTheDocument();
  });

  it("yields the keyboardPlace hint to edge focus", () => {
    seedKeyboardPlaceDraft();
    edgeFocusActions.setEdge(
      "aaaaaaaaaaaaaaaaaaaaaaaa",
      "startDate",
      "Editing start time",
      false,
    );
    const { wrapper } = createStoreWrapper();

    render(<SidebarStatusBar />, { wrapper });

    expect(screen.getByRole("status")).not.toHaveTextContent(
      /^Editing start time$/,
    );
    expect(screen.getByRole("status")).toHaveTextContent("adjusts start");
    expect(screen.queryByText(KEYBOARD_PLACE_HINT)).not.toBeInTheDocument();
  });

  it("replaces the idle shortcut tip with the time travel hint", () => {
    setTimeTravelZone("America/Denver");
    const { wrapper } = createStoreWrapper();

    render(<SidebarStatusBar />, { wrapper });

    expect(screen.getByRole("status")).toHaveTextContent(TIME_TRAVEL_HINT);
    expect(screen.queryByText(CREATE_EVENT_HINT)).not.toBeInTheDocument();
  });

  it("yields the time travel hint to keyboardPlace", () => {
    setTimeTravelZone("America/Denver");
    seedKeyboardPlaceDraft();
    const { wrapper } = createStoreWrapper();

    render(<SidebarStatusBar />, { wrapper });

    expect(screen.getByRole("status")).toHaveTextContent(KEYBOARD_PLACE_HINT);
    expect(screen.queryByText(TIME_TRAVEL_HINT)).not.toBeInTheDocument();
  });

  it("yields the time travel hint to event jump", () => {
    setTimeTravelZone("America/Denver");
    eventJumpActions.setActive(true);
    const { wrapper } = createStoreWrapper();

    render(<SidebarStatusBar />, { wrapper });

    expect(screen.getByRole("status")).toHaveTextContent(EVENT_JUMP_IDLE_HINT);
    expect(screen.queryByText(TIME_TRAVEL_HINT)).not.toBeInTheDocument();
  });
});
