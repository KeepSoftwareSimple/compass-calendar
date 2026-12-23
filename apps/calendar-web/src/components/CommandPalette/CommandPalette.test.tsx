import "@testing-library/jest-dom";
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { EventIdSchema } from "@core/types/domain-primitives";
import { EventScheduleSchema } from "@core/types/event.contracts";
import dayjs from "@core/util/date/dayjs";
import { renderWithStore } from "@web/__tests__/render-with-store";
import { createMockEvent } from "@web/__tests__/utils/factories/event.factory";
import { mockModuleForFile } from "@web/__tests__/utils/mock-module.test.util";
import { createMockOfflineDataStore } from "@web/__tests__/utils/storage/mock-offline-data-store.util";
import * as Track from "@web/auth/posthog/track";
import { type AppAccess } from "@web/billing/useAppAccess";
import * as realBookingQuery from "@web/booking/booking.query";
import { resetOfflineDataStoreForTests } from "@web/common/storage/offline-data/offline-data.store.registry";
import { onViewCommand } from "@web/common/utils/dom/view-command-bus";
import { type EventMutationDependencies } from "@web/events/mutations/useEventMutations";
import { resetEventRepositorySourceForTests } from "@web/events/repositories/event.repository.source.store";
import { type EventRepository } from "@web/events/repositories/event.repository.types";
import {
  undoHistoryActions,
  useUndoHistoryStore,
} from "@web/events/stores/undo.store";
import {
  selectIsCmdPaletteOpen,
  settingsActions,
  useSettingsStore,
} from "@web/settings/settings.store";
import { POINTER_EVENT_JUMP_REQUEST } from "@web/shortcuts/keyboard-only/pointer-grid-bridge";
import { usePointerHintStore } from "@web/shortcuts/keyboard-only/pointer-hint.store";
import {
  eventJumpActions,
  useEventJumpStore,
} from "@web/shortcuts/shift-hint/event-jump.store";
import { recordRecentCommand } from "./recent-commands.store";
import {
  afterAll,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  setSystemTime,
  spyOn,
} from "bun:test";

const mockUseBookingPageQuery = mock(() => ({
  data: undefined,
  isSuccess: true,
  isFetching: false,
}));

mockModuleForFile("@web/booking/booking.query", realBookingQuery, {
  useBookingPageQuery: (enabled: boolean) =>
    enabled
      ? mockUseBookingPageQuery()
      : { data: undefined, isSuccess: false, isFetching: false },
});

const mockNavigate = mock();
// Bun's mock.module is process-wide, so mock the router's useNavigate directly
// rather than relying on a real RouterProvider. Snapshotted into a plain
// object because mock.module mutates the live module object in place, and
// the factory checks a flag on every call (flipped off in afterAll) so files
// running later in the same process get the real hook back - restoring the
// module in afterAll instead would race with other files' top-level imports.
const actualTanstackRouter = { ...(await import("@tanstack/react-router")) };
let isNavigateMocked = true;

mock.module("@tanstack/react-router", () => ({
  ...actualTanstackRouter,
  useLocation: (...args: unknown[]) =>
    isNavigateMocked
      ? { pathname: "/week", search: {} }
      : // biome-ignore lint/correctness/useHookAtTopLevel: Same fixed test-fixture switch as useNavigate below.
        actualTanstackRouter.useLocation(...(args as [])),
  useNavigate: (...args: unknown[]) =>
    isNavigateMocked
      ? mockNavigate
      : // biome-ignore lint/correctness/useHookAtTopLevel: this is a mock.module factory, not a component - the flag is stable for the lifetime of any given render (it only flips once, in afterAll, after this file's components have unmounted).
        actualTanstackRouter.useNavigate(...(args as [])),
}));

// Defaults to false so every pre-existing test in this file keeps the
// signed-out palette it was written against; only the plan-pill tests flip it.
let authenticated = false;
let isSessionMocked = true;
const actualUseSession = (await import("@web/auth/compass/session/useSession"))
  .useSession;
mock.module("@web/auth/compass/session/useSession", () => ({
  useSession: (...args: Parameters<typeof actualUseSession>) =>
    isSessionMocked
      ? { authenticated, setAuthenticated: mock() }
      : actualUseSession(...args),
}));

let access: AppAccess = { kind: "open" };
let isAppAccessMocked = true;
const actualAppAccessModule = await import("@web/billing/useAppAccess");
const actualUseAppAccess = actualAppAccessModule.useAppAccess;
const actualUseIsAppAccessPending = actualAppAccessModule.useIsAppAccessPending;
const isAccessPending = false;
mock.module("@web/billing/useAppAccess", () => ({
  useAppAccess: (...args: Parameters<typeof actualUseAppAccess>) =>
    isAppAccessMocked ? access : actualUseAppAccess(...args),
  useIsAppAccessPending: () =>
    isAppAccessMocked ? isAccessPending : actualUseIsAppAccessPending(),
}));

afterAll(() => {
  isNavigateMocked = false;
  isAppAccessMocked = false;
  isSessionMocked = false;
});

const { CommandPalette, LifeCommandPalette } = await import("./CommandPalette");

const onGoToToday = mock();
const onShowShortcuts = mock();

const renderPalette = (
  mutationDependencies?: EventMutationDependencies,
  currentView: "day" | "week" = "week",
) =>
  renderWithStore(
    <CommandPalette
      currentView={currentView}
      onGoToToday={onGoToToday}
      onShowShortcuts={onShowShortcuts}
      placeholder="Try: 'create', 'bug', or 'code'"
      mutationDependencies={mutationDependencies}
    />,
    { settings: { isCmdPaletteOpen: true } },
  );

const getInput = () =>
  screen.getByLabelText("Command palette search") as HTMLInputElement;

// The active row is the one the component paints with the active token; this
// is driven by our own activeIndex, which is exactly what we want to assert.
// Scoped to the label span (not the row's full textContent) so it isn't
// polluted by the row's keycap chip text (e.g. "Go to DayD").
const activeRowText = (container: HTMLElement) =>
  container.ownerDocument.querySelector(".bg-surface-overlay > span")
    ?.textContent ?? null;

// Match highlighting splits a matched label into text + <strong> nodes, so
// testing-library's default getByText(string) (which only looks at an
// element's own direct text-node children, not nested descendants) stops
// matching the label span once part of it is highlighted. This checks full
// recursive textContent instead, scoped to the label span specifically
// (the row's `<button>` has the same full text and would otherwise also match).
const rowLabel = (label: string) =>
  screen.getByText(
    (_content, element) =>
      element?.tagName === "SPAN" && element?.textContent === label,
  );

const isOpen = () => selectIsCmdPaletteOpen(useSettingsStore.getState());

describe("CommandPalette", () => {
  beforeEach(() => {
    mockNavigate.mockClear();
    onGoToToday.mockClear();
    onShowShortcuts.mockClear();
    access = { kind: "open" };
    authenticated = false;
  });

  // The plan pill shares the row's end slot with the shortcut chips, so both
  // have to survive together.
  it("shows the plan beside the billing row", () => {
    authenticated = true;
    access = {
      kind: "server",
      status: "trialing",
      isReadOnly: false,
      trialEndsAt: dayjs().add(5, "day").toISOString(),
    };
    renderPalette();

    const accounts = rowLabel("Manage Accounts").closest(
      "button",
    ) as HTMLElement;
    expect(within(accounts).queryByText(/Trial|Premium|Free/)).toBeNull();
    expect(within(accounts).getByText(",")).toBeInTheDocument();

    const billing = rowLabel("Manage Billing").closest("button") as HTMLElement;
    expect(within(billing).getByText("Trial \u00b7 5d")).toBeInTheDocument();
  });

  it("leaves the account row bare when there is no plan to report", () => {
    authenticated = true;
    renderPalette();

    const row = rowLabel("Manage Accounts").closest("button") as HTMLElement;

    expect(within(row).queryByText(/Trial|Premium|Free/)).toBeNull();
    expect(screen.queryByText("Manage Billing")).toBeNull();
  });

  it("finds the weekly reflection setting by notification, review, and week", async () => {
    authenticated = true;
    const user = userEvent.setup();
    renderPalette();

    const input = getInput();
    for (const keyword of ["notification", "review", "week"]) {
      await user.clear(input);
      await user.type(input, keyword);
      expect(
        screen.getByRole("option", { name: "Weekly reflection emails" }),
      ).toBeVisible();
    }

    await user.click(
      screen.getByRole("option", { name: "Weekly reflection emails" }),
    );
    expect(useSettingsStore.getState()).toMatchObject({
      isCmdPaletteOpen: false,
      isSettingsOpen: true,
      settingsPage: "notifications",
      settingsFocus: "weekly-reflection",
      overlayOpenedFromPalette: true,
    });
  });

  it("shows Meeting settings when signed in", () => {
    authenticated = true;
    renderPalette();

    expect(rowLabel("Meeting settings")).toBeInTheDocument();
  });

  it("hides Meeting settings when signed out", () => {
    renderPalette();

    expect(screen.queryByText("Meeting settings")).toBeNull();
  });

  it("badges create actions as Premium when billing is read-only", () => {
    authenticated = true;
    access = {
      kind: "server",
      status: "awaiting_checkout",
      isReadOnly: true,
      trialEndsAt: null,
    };
    renderPalette();

    const row = rowLabel("Create event").closest("button") as HTMLElement;
    expect(within(row).getByText("Premium")).toBeInTheDocument();
  });

  it("records a click unavailable attempt for a Premium create action", () => {
    authenticated = true;
    access = {
      kind: "server",
      status: "awaiting_checkout",
      isReadOnly: true,
      trialEndsAt: null,
    };
    const track = spyOn(Track, "track");
    renderPalette();

    fireEvent.click(rowLabel("Create event").closest("button") as HTMLElement);

    expect(track).toHaveBeenCalledWith(
      "shortcut_unavailable_attempt",
      expect.objectContaining({
        invocation_method: "click",
        reason_code: "billing_locked",
        shortcut_type: "create-event",
      }),
    );
    track.mockRestore();
  });

  it("renders all sections with items and focuses the input on mount", () => {
    const { container } = renderPalette();

    expect(screen.getByText("Navigation")).toBeInTheDocument();
    expect(screen.getByText("Common Actions")).toBeInTheDocument();
    // Only the heading matches here: useShowAccountsCmdItems' "Manage
    // Accounts" item is gated on auth, and this render is unauthenticated
    // (no SessionContext.Provider — see session.context.ts's default).
    expect(screen.getByText("More")).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "Settings" }),
    ).toBeInTheDocument();

    // Navigation always lists Today first, then app views.
    expect(screen.getByText("Go to Today")).toBeInTheDocument();
    expect(screen.getByText("Go to Day")).toBeInTheDocument();
    expect(screen.queryByText("Go to Week")).not.toBeInTheDocument();
    expect(screen.getByText("Go to Life")).toBeInTheDocument();
    expect(screen.getByText("Create event")).toBeInTheDocument();
    expect(screen.getByText("Create all-day event")).toBeInTheDocument();
    expect(screen.getByText(/Change default timezone/)).toBeInTheDocument();
    expect(screen.getByText("Show second timezone")).toBeInTheDocument();
    expect(getInput()).toHaveFocus();
    // First option is active by default.
    expect(activeRowText(container)).toBe("Go to Today");

    const optionKeycaps = (name: string) =>
      screen.getByRole("option", { name }).querySelector("[aria-hidden='true']")
        ?.textContent;
    expect(optionKeycaps("Toggle sidebar")).toBe("]");
    expect(optionKeycaps("Focus month picker")).toBe("I");
    expect(optionKeycaps("Open Up Next event")).toBe("N");
    expect(optionKeycaps("Join meeting")).toBe("V");
    expect(optionKeycaps("Show second timezone")).toBe("Z");
    expect(
      screen
        .getByRole("option", { name: "Settings" })
        .querySelectorAll("[aria-hidden='true']"),
    ).toHaveLength(2);
  });

  it("renders the Day and Week navigation shortcut tips", () => {
    const { unmount } = renderPalette();
    const dayRow = screen.getByText("Go to Day").closest("button");

    expect(dayRow?.querySelector("[aria-hidden='true']")?.textContent).toBe(
      "D",
    );

    unmount();
    renderPalette(undefined, "day");
    const weekRow = screen.getByText("Go to Week").closest("button");

    expect(weekRow?.querySelector("[aria-hidden='true']")?.textContent).toBe(
      "W",
    );
  });

  it("fuzzy-filters case-insensitively, dropping empty sections, and shows a no-results row", async () => {
    const { container } = renderPalette();

    fireEvent.change(getInput(), { target: { value: "create event" } });

    // Both create items match ("event" is a word-prefix hit on each label);
    // "Create event" ranks first (tie broken by authored order). Matched
    // text is now bolded, so query by full recursive textContent (rowLabel)
    // rather than the default getByText, which only reads direct children.
    expect(rowLabel("Create event")).toBeInTheDocument();
    expect(rowLabel("Create all-day event")).toBeInTheDocument();
    expect(activeRowText(container)).toBe("Create event");
    expect(screen.queryByText("Navigation")).not.toBeInTheDocument();
    expect(screen.queryByText("Settings")).not.toBeInTheDocument();
    expect(
      screen.queryByText("Connect Google Calendar"),
    ).not.toBeInTheDocument();

    fireEvent.change(getInput(), { target: { value: "zzzzz" } });
    // The sr-only live region echoes the same "No results for" copy, so
    // scope to the visible div specifically to avoid an ambiguous match.
    // The event search debounces, so the row starts as "Searching" and
    // settles to "No results" once the (empty, mocked) fetch resolves.
    await waitFor(() => {
      expect(
        screen.getByText(/No results for/, { selector: "div" }),
      ).toBeInTheDocument();
    });
  });

  it("matches a synonym keyword that doesn't appear in the label", () => {
    const { container } = renderPalette();

    fireEvent.change(getInput(), { target: { value: "day page" } });

    expect(rowLabel("Go to Day")).toBeInTheDocument();
    expect(activeRowText(container)).toBe("Go to Day");
  });

  it("moves the active option with arrows, wraps, and skips disabled items", () => {
    const { container } = renderPalette();
    const input = getInput();

    // The Undo row renders as a disabled button when there's no history.
    expect(
      screen.getByText("Undo last change").closest("button"),
    ).toBeDisabled();

    // First option active by default; ArrowUp wraps to the last (About) row.
    expect(activeRowText(container)).toBe("Go to Today");
    fireEvent.keyDown(input, { key: "ArrowUp" });
    expect(activeRowText(container)).toBe("About Compass");
    // ArrowDown from the last option wraps back to the first.
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(activeRowText(container)).toBe("Go to Today");

    // Walk down through Navigation (including legend rows) into Create.
    // Expand/collapse all-day sits after Create all-day event, then Share
    // availability; the next ArrowDown skips the disabled Undo row and lands
    // on Appearance.
    fireEvent.keyDown(input, { key: "ArrowDown" }); // Go to Day
    fireEvent.keyDown(input, { key: "ArrowDown" }); // Go to Life
    fireEvent.keyDown(input, { key: "ArrowDown" }); // Show shortcuts
    fireEvent.keyDown(input, { key: "ArrowDown" }); // Hide shortcut tips
    fireEvent.keyDown(input, { key: "ArrowDown" }); // Hide shortcut level
    fireEvent.keyDown(input, { key: "ArrowDown" }); // Month view
    fireEvent.keyDown(input, { key: "ArrowDown" }); // Practice shortcuts
    fireEvent.keyDown(input, { key: "ArrowDown" }); // Toggle sidebar
    fireEvent.keyDown(input, { key: "ArrowDown" }); // Focus month picker
    fireEvent.keyDown(input, { key: "ArrowDown" }); // skips Up Next + Join
    fireEvent.keyDown(input, { key: "ArrowDown" }); // Create all-day event
    expect(activeRowText(container)).toBe("Create all-day event");
    fireEvent.keyDown(input, { key: "ArrowDown" }); // Expand or collapse all-day
    expect(activeRowText(container)).toBe("Expand or collapse all-day events");
    fireEvent.keyDown(input, { key: "ArrowDown" }); // Share availability
    expect(activeRowText(container)).toBe("Share availability");
    fireEvent.keyDown(input, { key: "ArrowDown" }); // skips Undo last change
    expect(activeRowText(container)).toBe("Switch to dark theme");
  });

  it("runs the active item's onClick and closes on Enter", async () => {
    const onCreateTimedDraft = mock();
    const unsubscribe = onViewCommand("CREATE_TIMED_DRAFT", onCreateTimedDraft);
    renderPalette();
    const input = getInput();

    // Both create items score equally for this query; "Create event" ranks
    // first (and active) as the tie-break keeps the authored order.
    fireEvent.change(input, { target: { value: "Create event" } });
    fireEvent.keyDown(input, { key: "Enter" });

    // The click defers the emit to a microtask so the palette can unmount first.
    await waitFor(() => {
      expect(onCreateTimedDraft).toHaveBeenCalledTimes(1);
    });
    expect(isOpen()).toBe(false);
    expect(usePointerHintStore.getState().latestAttempt).toEqual({
      shortcutKey: "c",
      source: "palette",
    });
    unsubscribe();
  });

  it("resets the active option to the first after typing", () => {
    const { container } = renderPalette();
    const input = getInput();

    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(activeRowText(container)).toBe("Go to Day");

    fireEvent.change(input, { target: { value: "go" } });
    expect(activeRowText(container)).toBe("Go to Today");
  });

  it("closes on Escape", () => {
    renderPalette();
    fireEvent.keyDown(getInput(), { key: "Escape" });
    expect(isOpen()).toBe(false);
  });

  it("clears the search query when reopened after close", () => {
    renderPalette();
    const input = getInput();

    fireEvent.change(input, { target: { value: "ligh" } });
    expect(input).toHaveValue("ligh");
    expect(rowLabel("Switch to dark theme")).toBeInTheDocument();
    expect(screen.queryByText("Go to Today")).not.toBeInTheDocument();

    fireEvent.keyDown(input, { key: "Escape" });
    expect(isOpen()).toBe(false);

    act(() => {
      settingsActions.openCmdPalette();
    });
    expect(isOpen()).toBe(true);
    expect(getInput()).toHaveValue("");
    expect(screen.getByText("Go to Today")).toBeInTheDocument();
  });

  it("closes on outside press", () => {
    renderPalette();
    const overlay = document.querySelector(".backdrop-blur-sm") as HTMLElement;
    fireEvent.pointerDown(overlay);
    fireEvent.click(overlay);
    expect(isOpen()).toBe(false);
  });

  it("renders disabled Undo and Redo rows with keycaps when there is no history", () => {
    renderPalette();

    const undoRow = screen.getByText("Undo last change").closest("button");
    expect(undoRow).toBeDisabled();
    // Two keycap chips: the platform modifier and Z (see the aria-hidden
    // note in the Show Shortcuts test below).
    expect(undoRow?.querySelectorAll("[aria-hidden='true']")).toHaveLength(2);

    const redoRow = screen.getByText("Redo last change").closest("button");
    expect(redoRow).toBeDisabled();
    // Mod + Shift + Z → three keycap chips.
    expect(redoRow?.querySelectorAll("[aria-hidden='true']")).toHaveLength(3);
  });

  it("undoes the last change and closes when the Undo row is clicked", async () => {
    const before = createMockEvent({
      content: { kind: "details", title: "Before", description: "" },
    });
    undoHistoryActions.record({
      kind: "edit",
      id: before.id,
      before,
      after: {
        ...before,
        content: { kind: "details", title: "After", description: "" },
      },
    });
    const repository: EventRepository = {
      list: async () => [],
      create: async () => before,
      replace: async (id, input) => {
        // The write contract's guest-edit field never round-trips into the
        // read-side Event content this stub returns.
        const { attendees: _guestEdit, ...content } = input.content;
        return {
          ...before,
          id,
          content,
          schedule: input.schedule ?? before.schedule,
        };
      },
      delete: async () => {},
    };
    renderPalette({
      source: "local",
      repository,
      markWrite: async () => {},
      reportError: () => {},
    });

    const row = screen.getByText("Undo last change").closest("button");
    expect(row).not.toBeDisabled();

    fireEvent.click(row as HTMLButtonElement);

    // The click defers undo to a microtask so the palette can unmount first.
    await waitFor(() => {
      expect(useUndoHistoryStore.getState().past).toHaveLength(0);
      expect(useUndoHistoryStore.getState().future).toHaveLength(1);
    });
    expect(isOpen()).toBe(false);
  });

  it("redoes the last change and closes when the Redo row is clicked", async () => {
    const before = createMockEvent({
      content: { kind: "details", title: "Before", description: "" },
    });
    undoHistoryActions.record({
      kind: "edit",
      id: before.id,
      before,
      after: {
        ...before,
        content: { kind: "details", title: "After", description: "" },
      },
    });
    // Move the edit into the future stack so Redo is enabled.
    undoHistoryActions.commitUndo();
    const repository: EventRepository = {
      list: async () => [],
      create: async () => before,
      replace: async (id, input) => {
        // The write contract's guest-edit field never round-trips into the
        // read-side Event content this stub returns.
        const { attendees: _guestEdit, ...content } = input.content;
        return {
          ...before,
          id,
          content,
          schedule: input.schedule ?? before.schedule,
        };
      },
      delete: async () => {},
    };
    renderPalette({
      source: "local",
      repository,
      markWrite: async () => {},
      reportError: () => {},
    });

    const row = screen.getByText("Redo last change").closest("button");
    expect(row).not.toBeDisabled();

    fireEvent.click(row as HTMLButtonElement);

    await waitFor(() => {
      expect(useUndoHistoryStore.getState().past).toHaveLength(1);
      expect(useUndoHistoryStore.getState().future).toHaveLength(0);
    });
    expect(isOpen()).toBe(false);
  });

  it("renders a keycap chip for the shortcut and runs onShowShortcuts on click", () => {
    renderPalette();

    // `[aria-hidden='true']` (not `.c-keycap`) because SelectView.test.tsx
    // mocks ShortcutHint process-wide (bun's mock.module leaks across
    // files); its stub keeps aria-hidden but drops the real class.
    const row = screen.getByText("Show shortcuts").closest("button");
    expect(row?.querySelector("[aria-hidden='true']")?.textContent).toBe("?");

    fireEvent.click(row as HTMLButtonElement);
    expect(onShowShortcuts).toHaveBeenCalledTimes(1);
    expect(isOpen()).toBe(false);
  });

  it("keeps Google sync status and actions out of the command palette", () => {
    renderPalette();

    expect(
      screen.queryByText(/Google Calendar|calendar sync|calendar status/i),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Calendar up-to-date")).not.toBeInTheDocument();
  });

  it("activates a row on pointer move, without requiring a keypress", () => {
    const { container } = renderPalette();
    expect(activeRowText(container)).toBe("Go to Today");

    const dayRow = screen.getByText("Go to Day").closest("button");
    fireEvent.pointerMove(dayRow as HTMLButtonElement);

    expect(activeRowText(container)).toBe("Go to Day");
  });

  it("announces the result count in a live region, matching the visible copy", async () => {
    renderPalette();
    const liveRegion = () => screen.getByRole("status");

    // Nothing announced yet for an untouched, empty query.
    expect(liveRegion().textContent).toBe("");

    fireEvent.change(getInput(), { target: { value: "create event" } });
    expect(liveRegion().textContent).toBe("2 results");

    fireEvent.change(getInput(), { target: { value: "zzzzz" } });
    await waitFor(() => {
      expect(liveRegion().textContent).toBe("No results for “zzzzz”");
    });
  });

  it("renders keyboard hint footer chips", () => {
    renderPalette();

    expect(screen.getByText("Navigate")).toBeInTheDocument();
    expect(screen.getByText("Select")).toBeInTheDocument();
    expect(screen.getByText("Close")).toBeInTheDocument();
  });

  it("shows a Recent section with previously used commands, hidden while typing", () => {
    recordRecentCommand("go-to-day");

    renderPalette();

    const recentHeading = screen.getByText("Recent");
    const recentSection = recentHeading.closest("div.mb-1") as HTMLElement;
    expect(within(recentSection).getByText("Go to Day")).toBeInTheDocument();

    fireEvent.change(getInput(), { target: { value: "day" } });
    expect(screen.queryByText("Recent")).not.toBeInTheDocument();
  });

  it("records a command as recent when it's selected", () => {
    renderPalette();

    fireEvent.click(screen.getByText("Show shortcuts"));
    expect(isOpen()).toBe(false);

    // Same reopen pattern as "clears the search query when reopened after
    // close" — the store flip re-renders CommandPaletteContent in place.
    act(() => {
      settingsActions.openCmdPalette();
    });

    const recentHeading = screen.getByText("Recent");
    const recentSection = recentHeading.closest("div.mb-1") as HTMLElement;
    expect(
      within(recentSection).getByText("Show shortcuts"),
    ).toBeInTheDocument();
  });

  it("lists a matching event under Events and opens its day", async () => {
    resetEventRepositorySourceForTests();
    const dentist = createMockEvent({
      content: { kind: "details", title: "Dentist", description: "" },
      schedule: EventScheduleSchema.parse({
        kind: "timed",
        start: "2026-09-16T14:00:00.000Z",
        end: "2026-09-16T15:00:00.000Z",
        timeZone: "UTC",
      }),
    });
    const store = createMockOfflineDataStore();
    store.searchByTitle.mockResolvedValue([dentist]);
    resetOfflineDataStoreForTests(store as never);
    const card = document.createElement("div");
    card.setAttribute("data-week-interaction-event-id", dentist.id);
    document.body.appendChild(card);
    const jumps: string[] = [];
    const onJump = (event: Event) => {
      const detail = (event as CustomEvent<{ eventId?: string }>).detail;
      if (detail?.eventId) jumps.push(detail.eventId);
    };
    document.addEventListener(POINTER_EVENT_JUMP_REQUEST, onJump);

    try {
      renderPalette();
      fireEvent.change(getInput(), { target: { value: "dent" } });

      const row = await screen.findByRole("option", {
        name: "Dentist Wed, Sep 16, 2:00 PM",
      });
      expect(screen.getByText("Events")).toBeInTheDocument();
      fireEvent.click(row);

      expect(mockNavigate).toHaveBeenCalledWith({
        to: "/week/$dateString",
        params: { dateString: "2026-09-13" },
      });
      await waitFor(() => {
        expect(jumps).toEqual([dentist.id]);
      });
    } finally {
      document.removeEventListener(POINTER_EVENT_JUMP_REQUEST, onJump);
      card.remove();
      resetOfflineDataStoreForTests();
    }
  });

  it("records focus-find-event when a search result is picked", async () => {
    resetEventRepositorySourceForTests();
    const track = spyOn(Track, "track");
    const dentist = createMockEvent({
      content: { kind: "details", title: "Dentist", description: "" },
      schedule: EventScheduleSchema.parse({
        kind: "timed",
        start: "2026-09-16T14:00:00.000Z",
        end: "2026-09-16T15:00:00.000Z",
        timeZone: "UTC",
      }),
    });
    const store = createMockOfflineDataStore();
    store.searchByTitle.mockResolvedValue([dentist]);
    resetOfflineDataStoreForTests(store as never);

    try {
      renderPalette();
      fireEvent.change(getInput(), { target: { value: "dent" } });

      const row = await screen.findByRole("option", {
        name: "Dentist Wed, Sep 16, 2:00 PM",
      });
      fireEvent.click(row);

      const recorded = track.mock.calls.filter(
        ([name, props]) =>
          name === "shortcut_invoked" &&
          (props as { shortcut_id?: string }).shortcut_id ===
            "focus-find-event",
      );
      expect(recorded).toHaveLength(1);
    } finally {
      track.mockRestore();
      resetOfflineDataStoreForTests();
    }
  });

  it("shows a searching state until event results land", async () => {
    resetEventRepositorySourceForTests();
    const dentist = createMockEvent({
      content: { kind: "details", title: "Dentist", description: "" },
      schedule: EventScheduleSchema.parse({
        kind: "timed",
        start: "2026-09-16T14:00:00.000Z",
        end: "2026-09-16T15:00:00.000Z",
        timeZone: "UTC",
      }),
    });
    const store = createMockOfflineDataStore();
    let resolveSearch: (events: ReturnType<typeof createMockEvent>[]) => void =
      () => {};
    store.searchByTitle.mockReturnValue(
      new Promise((resolve) => {
        resolveSearch = resolve;
      }),
    );
    resetOfflineDataStoreForTests(store as never);

    try {
      renderPalette();
      fireEvent.change(getInput(), { target: { value: "devot" } });

      await waitFor(() => {
        expect(screen.getByText("Searching for “devot”")).toBeInTheDocument();
      });
      expect(screen.getByLabelText("Searching events")).toBeInTheDocument();
      expect(screen.getByRole("status").textContent).toBe("");

      resolveSearch([dentist]);

      await screen.findByRole("option", {
        name: "Dentist Wed, Sep 16, 2:00 PM",
      });
      expect(
        screen.queryByText("Searching for “devot”"),
      ).not.toBeInTheDocument();
    } finally {
      resetOfflineDataStoreForTests();
    }
  });

  it("shows no results only after the search settles", async () => {
    resetEventRepositorySourceForTests();
    const store = createMockOfflineDataStore();
    let resolveSearch: (events: ReturnType<typeof createMockEvent>[]) => void =
      () => {};
    store.searchByTitle.mockReturnValue(
      new Promise((resolve) => {
        resolveSearch = resolve;
      }),
    );
    resetOfflineDataStoreForTests(store as never);

    try {
      renderPalette();
      fireEvent.change(getInput(), { target: { value: "devot" } });

      await waitFor(() => {
        expect(screen.getByText("Searching for “devot”")).toBeInTheDocument();
      });

      resolveSearch([]);

      await waitFor(() => {
        expect(
          screen.getByText("No results for “devot”", { selector: "div" }),
        ).toBeInTheDocument();
      });
    } finally {
      resetOfflineDataStoreForTests();
    }
  });

  it("marks a recurring occurrence with Repeats", async () => {
    resetEventRepositorySourceForTests();
    const seriesId = EventIdSchema.parse("aaaaaaaaaaaaaaaaaaaaaaaa");
    const devotion = createMockEvent({
      content: { kind: "details", title: "Devotion", description: "" },
      schedule: EventScheduleSchema.parse({
        kind: "timed",
        start: "2026-09-21T07:30:00.000Z",
        end: "2026-09-21T08:00:00.000Z",
        timeZone: "UTC",
      }),
      recurrence: { kind: "occurrence", seriesId },
    });
    const store = createMockOfflineDataStore();
    store.searchByTitle.mockResolvedValue([devotion]);
    resetOfflineDataStoreForTests(store as never);

    try {
      renderPalette();
      fireEvent.change(getInput(), { target: { value: "devot" } });

      const row = await screen.findByRole("option", {
        name: "Devotion Mon, Sep 21, 7:30 AM Repeats",
      });
      expect(row).toBeInTheDocument();
    } finally {
      resetOfflineDataStoreForTests();
    }
  });

  it("keeps Events rows out of the tab order so focus stays on the search field", async () => {
    resetEventRepositorySourceForTests();
    const dentist = createMockEvent({
      content: { kind: "details", title: "Dentist", description: "" },
      schedule: EventScheduleSchema.parse({
        kind: "timed",
        start: "2026-09-16T14:00:00.000Z",
        end: "2026-09-16T15:00:00.000Z",
        timeZone: "UTC",
      }),
    });
    const store = createMockOfflineDataStore();
    store.searchByTitle.mockResolvedValue([dentist]);
    resetOfflineDataStoreForTests(store as never);

    try {
      const user = userEvent.setup();
      renderPalette();
      await user.type(getInput(), "dent");

      const row = await screen.findByRole("option", {
        name: "Dentist Wed, Sep 16, 2:00 PM",
      });
      expect(row).toHaveAttribute("tabindex", "-1");
      expect(getInput()).toHaveFocus();

      await user.tab();
      expect(row).not.toHaveFocus();
    } finally {
      resetOfflineDataStoreForTests();
    }
  });

  it("pins a Go to date row and selects that day's column on Enter", async () => {
    setSystemTime(new Date("2026-09-15T12:00:00.000Z"));
    eventJumpActions.reset();
    mockNavigate.mockResolvedValue(undefined);

    try {
      renderPalette();
      fireEvent.change(getInput(), { target: { value: "oct 3" } });

      expect(
        screen.getByRole("option", { name: "Go to Sat, Oct 3, 2026" }),
      ).toBeInTheDocument();
      fireEvent.keyDown(getInput(), { key: "Enter" });

      expect(mockNavigate).toHaveBeenCalledWith({
        to: "/week/$dateString",
        params: { dateString: "2026-09-27" },
      });
      await waitFor(() => {
        expect(useEventJumpStore.getState().activeDayKeys).toEqual([
          "2026-10-03",
        ]);
      });
      expect(useEventJumpStore.getState().announcement).toBe(
        "Showing week of Saturday, October 3, 2026",
      );
      expect(isOpen()).toBe(false);
    } finally {
      setSystemTime();
      eventJumpActions.reset();
    }
  });
});

describe("LifeCommandPalette", () => {
  it("does not render Google sync status", () => {
    renderWithStore(
      <LifeCommandPalette placeholder="Try: 'day', 'week', or 'feedback'" />,
      { settings: { isCmdPaletteOpen: true } },
    );

    expect(screen.queryByText("Calendar up-to-date")).not.toBeInTheDocument();
  });

  it("offers event notifications in Settings", () => {
    renderWithStore(
      <LifeCommandPalette placeholder="Try: 'day', 'week', or 'feedback'" />,
      { settings: { isCmdPaletteOpen: true } },
    );

    expect(
      screen.getByRole("option", { name: "Enable event notifications" }),
    ).toBeInTheDocument();
  });
});
