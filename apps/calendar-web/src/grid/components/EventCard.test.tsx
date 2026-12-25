import { act, fireEvent, render, screen } from "@testing-library/react";
import tinycolor from "tinycolor2";
import * as Track from "@web/auth/posthog/track";
import { brighten } from "@web/common/styles/color.utils";
import { getEventPalette } from "@web/common/styles/theme.util";
import { type GridEvent } from "@web/common/types/web.event.types";
import {
  GRID_EVENT_SIDEBAR_EDITING_BOX_SHADOW,
  resolveEventFocusIndicatorColor,
} from "@web/grid/components/calendar-accent.util";
import { pastEventFill } from "@web/grid/components/grid-event-card-shell";
import {
  COMPACT_EVENT_MAX_HEIGHT,
  GRID_EVENT_TITLE_COMPACT_FONT_SIZE,
  GRID_EVENT_TITLE_COMPACT_LINE_HEIGHT,
  GRID_EVENT_TITLE_FONT_SIZE,
  HIDDEN_EVENT_STRIP_WIDTH,
} from "@web/grid/grid.constants";
import { EVENT_CONTENT_ATTRIBUTE } from "@web/grid/interaction/dom";
import {
  initialEdgeFocusState,
  useEdgeFocusStore,
} from "@web/grid/shortcuts/edge-focus.store";
import { useThemeStore } from "@web/settings/theme/theme.store";
import {
  resetEffectiveTimeZoneStoreForTests,
  setPinnedTimeZone,
} from "@web/timezone/effective-timezone.store";
import {
  afterEach,
  describe,
  expect,
  it,
  mock,
  setSystemTime,
  spyOn,
} from "bun:test";
import "@testing-library/jest-dom";

import { AllDayEventCard } from "./AllDayEventCard";
import { TimedEventCard } from "./TimedEventCard";

const createEvent = (overrides: Partial<GridEvent> = {}): GridEvent =>
  ({
    _id: "event-1",
    endDate: "2024-01-15T10:00:00.000Z",
    isAllDay: false,
    position: {
      dragOffset: { x: 0, y: 0 },
      horizontalOrder: 0,
      initialX: null,
      initialY: null,
      isOverlapping: false,
      totalEventsInGroup: 1,
      widthMultiplier: 1,
    },
    recurrence: undefined,
    startDate: "2024-01-15T09:00:00.000Z",
    title: "Planning block",
    ...overrides,
  }) as GridEvent;

const position = {
  height: 60,
  left: 10,
  top: 20,
  width: 140,
};

describe("EventCard", () => {
  it("keeps week edit shadows out of focus while leaving the real draft actionable", () => {
    const event = createEvent();
    const activate = mock(() => {});
    const { container } = render(
      <>
        <TimedEventCard
          displayMode="placeholder"
          motionMode="idle"
          event={event}
          isDecorative
          position={position}
        />
        <TimedEventCard
          displayMode="draft"
          motionMode="idle"
          event={event}
          onEventKeyDown={activate}
          position={position}
        />
        <AllDayEventCard
          event={{ ...event, isAllDay: true }}
          isDecorative
          isPlaceholder
          position={position}
        />
      </>,
    );

    expect(
      screen.getAllByRole("button", { name: /Planning block/ }),
    ).toHaveLength(1);
    for (const shadow of container.querySelectorAll("[inert]")) {
      expect(shadow).toHaveAttribute("aria-hidden", "true");
      expect(shadow).not.toHaveAttribute("role");
      expect(shadow).not.toHaveAttribute("tabindex");
    }
    expect(container.querySelectorAll("[inert]")).toHaveLength(2);
    fireEvent.keyDown(screen.getByRole("button", { name: /Planning block/ }), {
      key: "Enter",
    });
    expect(activate).toHaveBeenCalledTimes(1);
  });

  afterEach(() => {
    setSystemTime();
    useEdgeFocusStore.setState(initialEdgeFocusState, true);
    resetEffectiveTimeZoneStoreForTests();
  });

  it("labels timed events in the pinned calendar zone, not the event zone wall clock", () => {
    setSystemTime(new Date("2026-10-31T17:00:00.000Z"));
    setPinnedTimeZone("America/Denver");
    render(
      <TimedEventCard
        displayMode="saved"
        event={createEvent({
          startDate: "2099-10-31T18:00:00.000Z",
          endDate: "2099-10-31T19:30:00.000Z",
          timeZone: "Europe/Berlin",
          title: "Monthly Ritual",
        })}
        motionMode="idle"
        position={{ ...position, height: 80 }}
      />,
    );

    expect(screen.getByText("12 - 1:30 PM")).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: "Timed event: Monthly Ritual, 12 - 1:30 PM",
      }),
    ).toBeInTheDocument();
  });

  it("renders timed event details and interaction attributes", () => {
    render(
      <TimedEventCard
        displayMode="saved"
        event={createEvent({
          startDate: "2099-01-15T09:00:00.000Z",
          endDate: "2099-01-15T10:00:00.000Z",
        })}
        interactionAttributes={{
          "data-week-interaction-event-id": "event-1",
          "data-week-interaction-event-type": "timed",
        }}
        motionMode="idle"
        position={position}
      />,
    );

    const card = screen.getByRole("button", {
      name: "Timed event: Planning block, 9 - 10 AM",
    });
    expect(card).not.toHaveAttribute("aria-disabled");
    expect(card).toHaveAttribute("data-week-interaction-event-id", "event-1");
    expect(screen.getByText("Planning block")).toBeInTheDocument();

    const timeLabel = screen.getByText("9 - 10 AM");
    expect(timeLabel).toHaveAttribute("data-calendar-event-time-label", "true");
  });

  it("shows nothing for a blank timed title while screen readers still get a name", () => {
    render(
      <TimedEventCard
        displayMode="saved"
        event={createEvent({
          title: "",
          startDate: "2099-01-15T09:00:00.000Z",
          endDate: "2099-01-15T10:00:00.000Z",
        })}
        motionMode="idle"
        position={position}
      />,
    );

    expect(
      screen.getByRole("button", {
        name: "Timed event: Untitled event, 9 - 10 AM",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("Untitled event")).toHaveClass("sr-only");
  });

  it("wraps a long timed event title at word boundaries and clamps with an ellipsis", () => {
    render(
      <TimedEventCard
        displayMode="saved"
        event={createEvent({
          startDate: "2099-01-15T09:00:00.000Z",
          endDate: "2099-01-15T10:00:00.000Z",
          title:
            "Journaling-Flow-Experiment with James: Part 2/2: The Miner's Sifting Pan",
        })}
        motionMode="idle"
        position={position}
      />,
    );

    const title = screen.getByText(
      "Journaling-Flow-Experiment with James: Part 2/2: The Miner's Sifting Pan",
    );

    // Word-boundary wrapping with a mid-word fallback for unbreakable tokens,
    // not the old wordBreak: "break-all" that split every word.
    expect(title.style.overflowWrap).toBe("anywhere");
    expect(title.style.wordBreak).toBe("");
    expect(title.style.fontSize).toBe(GRID_EVENT_TITLE_FONT_SIZE);

    // -webkit-line-clamp renders the trailing ellipsis itself once the title
    // overflows its clamped line count.
    expect(title.style.display).toBe("-webkit-box");
    expect(title.style.webkitLineClamp).toBe("3");
  });

  it("renders a compact single-line title for a very short event", () => {
    render(
      <TimedEventCard
        displayMode="saved"
        event={createEvent({
          startDate: "2099-01-15T09:00:00.000Z",
          endDate: "2099-01-15T09:15:00.000Z",
        })}
        motionMode="idle"
        position={{ ...position, height: 15 }}
      />,
    );

    const title = screen.getByText("Planning block");
    expect(title.style.fontSize).toBe(GRID_EVENT_TITLE_COMPACT_FONT_SIZE);
    expect(title.style.lineHeight).toBe(GRID_EVENT_TITLE_COMPACT_LINE_HEIGHT);
    expect(title.style.webkitLineClamp).toBe("1");
  });

  it("keeps the timed selected state on the flat event color", () => {
    render(
      <TimedEventCard
        displayMode="saved"
        event={createEvent({
          startDate: "2099-01-15T09:00:00.000Z",
          endDate: "2099-01-15T10:00:00.000Z",
        })}
        isSelected={true}
        motionMode="idle"
        position={position}
      />,
    );

    const card = screen.getByRole("button", {
      name: "Timed event: Planning block, 9 - 10 AM",
    });

    expect(card).toHaveClass("bg-(--event-bg)");
    expect(card).not.toHaveClass("bg-event-selected");
    expect(card.style.getPropertyValue("--event-bg")).toBe(
      getEventPalette().base,
    );
    expect(card.style.boxShadow).toContain(
      GRID_EVENT_SIDEBAR_EDITING_BOX_SHADOW,
    );
  });

  it("keeps provider colorHex on a sidebar-editing timed card", () => {
    render(
      <TimedEventCard
        displayMode="draft"
        event={createEvent({
          colorHex: "#c4b5fd",
          startDate: "2099-01-15T09:00:00.000Z",
          endDate: "2099-01-15T10:00:00.000Z",
        })}
        isSelected={true}
        motionMode="idle"
        position={position}
      />,
    );

    const card = screen.getByRole("button", {
      name: "Timed event: Planning block, 9 - 10 AM",
    });
    expect(card.style.getPropertyValue("--event-bg")).toBe("#c4b5fd");
    expect(card.style.boxShadow).toContain(
      GRID_EVENT_SIDEBAR_EDITING_BOX_SHADOW,
    );
  });

  it("paints the sidebar-editing ring on all-day cards", () => {
    render(
      <AllDayEventCard
        event={createEvent({ isAllDay: true, title: "Conference" })}
        isPlaceholder={false}
        isSelected={true}
        position={position}
      />,
    );

    const card = screen.getByRole("button", {
      name: "All-day event: Conference",
    });
    expect(card.style.boxShadow).toContain(
      GRID_EVENT_SIDEBAR_EDITING_BOX_SHADOW,
    );
  });

  it("paints a timed event with its content color slot fill", () => {
    render(
      <TimedEventCard
        displayMode="saved"
        event={createEvent({
          color: "blue",
          startDate: "2099-01-15T09:00:00.000Z",
          endDate: "2099-01-15T10:00:00.000Z",
        })}
        motionMode="idle"
        position={position}
      />,
    );

    const card = screen.getByRole("button", {
      name: "Timed event: Planning block, 9 - 10 AM",
    });
    expect(card.style.getPropertyValue("--event-bg")).toBe(
      getEventPalette("blue").base,
    );
  });

  it("paints a timed draft with the same slot fill as the saved card", () => {
    render(
      <TimedEventCard
        displayMode="draft"
        event={createEvent({
          color: "red",
          startDate: "2099-01-15T09:00:00.000Z",
          endDate: "2099-01-15T10:00:00.000Z",
        })}
        motionMode="idle"
        position={position}
      />,
    );

    const card = screen.getByRole("button", {
      name: "Timed event: Planning block, 9 - 10 AM",
    });
    expect(card.style.getPropertyValue("--event-bg")).toBe(
      getEventPalette("red").base,
    );
    const expectedFilter = document.createElement("div").style;
    expectedFilter.filter = "drop-shadow(0 1px 2px rgb(0 0 0 / 0.28))";
    expect(expectedFilter.filter).not.toBe("");
    expect(card.style.filter).toBe(expectedFilter.filter);
  });

  it("paints a merged timed card with a whole-card gradient across its calendars", () => {
    render(
      <TimedEventCard
        calendarIdentity={{
          name: "Work",
          backgroundColor: "#3b82f6",
          otherCopies: [
            { label: "ahab@gmail.com", backgroundColor: "#ef4444" },
          ],
        }}
        displayMode="saved"
        event={createEvent({
          color: "blue",
          startDate: "2099-01-15T09:00:00.000Z",
          endDate: "2099-01-15T10:00:00.000Z",
        })}
        motionMode="idle"
        position={position}
      />,
    );

    const card = screen.getByRole("button", {
      name: "Timed event: Planning block, 9 - 10 AM, Work calendar, also on ahab@gmail.com",
    });
    expect(card.style.getPropertyValue("--event-bg-image")).toBe(
      "linear-gradient(135deg, #3b82f6, #ef4444)",
    );
    expect(card).toHaveClass("bg-(image:--event-bg-image)");
    // The gradient replaces the event's own color slot fill, and the flat
    // fallback underneath is the first stop rather than a stale neutral.
    expect(card.style.getPropertyValue("--event-bg")).toBe("#3b82f6");
    // No separate accent strip: the content wrapper is the card's first child.
    expect(card.firstElementChild).toHaveTextContent("Planning block");
  });

  it("keeps the flat accent strip on an ordinary timed card", () => {
    render(
      <TimedEventCard
        calendarIdentity={{ name: "Work", backgroundColor: "#3b82f6" }}
        displayMode="saved"
        event={createEvent({
          startDate: "2099-01-15T09:00:00.000Z",
          endDate: "2099-01-15T10:00:00.000Z",
        })}
        motionMode="idle"
        position={position}
      />,
    );

    const card = screen.getByRole("button", {
      name: "Timed event: Planning block, 9 - 10 AM, Work calendar",
    });
    expect(card.style.getPropertyValue("--event-bg-image")).toBe("");
    expect(card).not.toHaveClass("bg-(image:--event-bg-image)");
    expect(card.style.getPropertyValue("--event-bg")).toBe(
      getEventPalette().base,
    );
    const strip = card.firstElementChild as HTMLElement;
    expect(strip).toHaveAttribute("aria-hidden", "true");
    expect(strip.style.backgroundColor).toBe("rgb(59, 130, 246)");
  });

  it("dims every stop of a merged timed card once it is in the past", () => {
    render(
      <TimedEventCard
        calendarIdentity={{
          name: "Work",
          backgroundColor: "#3b82f6",
          otherCopies: [
            { label: "ahab@gmail.com", backgroundColor: "#ef4444" },
          ],
        }}
        displayMode="saved"
        event={createEvent({
          startDate: "2020-01-15T09:00:00.000Z",
          endDate: "2020-01-15T10:00:00.000Z",
        })}
        motionMode="idle"
        position={position}
      />,
    );

    const card = screen.getByRole("button", {
      name: "Timed event: Planning block, 9 - 10 AM, Work calendar, also on ahab@gmail.com",
    });
    expect(card.style.getPropertyValue("--event-bg-image")).toBe(
      `linear-gradient(135deg, ${pastEventFill("#3b82f6")}, ${pastEventFill("#ef4444")})`,
    );
    // Past cards stay dimmed on hover instead of snapping to full brightness.
    expect(card.style.getPropertyValue("--event-hover-bg-image")).toBe(
      card.style.getPropertyValue("--event-bg-image"),
    );
  });

  it("keeps timed event keyboard activation from reaching parent shortcuts", () => {
    const onEventKeyDown = mock();
    const onParentKeyDown = mock();

    render(
      // biome-ignore lint/a11y/noStaticElementInteractions: test wrapper simulates a parent shortcut listener.
      <div onKeyDown={onParentKeyDown}>
        <TimedEventCard
          displayMode="saved"
          event={createEvent()}
          motionMode="idle"
          onEventKeyDown={onEventKeyDown}
          position={position}
        />
      </div>,
    );

    fireEvent.keyDown(screen.getByRole("button"), { key: "Enter" });

    expect(onEventKeyDown).toHaveBeenCalledTimes(1);
    expect(onParentKeyDown).not.toHaveBeenCalled();
  });

  it("dispatches contextmenu on Space and records edit-menu", () => {
    const track = spyOn(Track, "track");
    const menuTargets: EventTarget[] = [];
    const onContextMenu = (event: Event) => {
      if (event.target) menuTargets.push(event.target);
      event.preventDefault();
    };
    document.addEventListener("contextmenu", onContextMenu);

    render(
      <TimedEventCard
        displayMode="saved"
        event={createEvent()}
        motionMode="idle"
        position={position}
      />,
    );

    const card = screen.getByRole("button");
    fireEvent.keyDown(card, { key: " ", code: "Space" });

    expect(menuTargets).toEqual([card]);
    const recorded = track.mock.calls.filter(
      ([name, props]) =>
        name === "shortcut_invoked" &&
        (props as { shortcut_id?: string }).shortcut_id === "edit-menu",
    );
    expect(recorded).toHaveLength(1);

    document.removeEventListener("contextmenu", onContextMenu);
    track.mockRestore();
  });

  it("dispatches contextmenu on Space for an all-day event card", () => {
    let fired = false;
    document.addEventListener("contextmenu", (event) => {
      fired = true;
      event.preventDefault();
    });

    render(
      <AllDayEventCard
        event={createEvent({
          endDate: "2024-01-16T00:00:00.000Z",
          isAllDay: true,
          startDate: "2024-01-15T00:00:00.000Z",
          title: "All-day offsite",
        })}
        isPlaceholder={false}
        position={{ ...position, height: 28 }}
      />,
    );

    fireEvent.keyDown(screen.getByRole("button"), { key: " ", code: "Space" });
    expect(fired).toBe(true);
  });

  it("ignores repeated Space keydown without opening the menu again", () => {
    const menuTargets: EventTarget[] = [];
    document.addEventListener("contextmenu", (event) => {
      if (event.target) menuTargets.push(event.target);
      event.preventDefault();
    });

    render(
      <TimedEventCard
        displayMode="saved"
        event={createEvent()}
        motionMode="idle"
        position={position}
      />,
    );

    const card = screen.getByRole("button");
    fireEvent.keyDown(card, { key: " ", code: "Space", repeat: false });
    fireEvent.keyDown(card, { key: " ", code: "Space", repeat: true });
    expect(menuTargets).toHaveLength(1);
  });

  it("does not open the menu on Shift+Space", () => {
    let fired = false;
    document.addEventListener("contextmenu", () => {
      fired = true;
    });

    render(
      <TimedEventCard
        displayMode="saved"
        event={createEvent()}
        motionMode="idle"
        position={position}
      />,
    );

    fireEvent.keyDown(screen.getByRole("button"), {
      key: " ",
      code: "Space",
      shiftKey: true,
    });
    expect(fired).toBe(false);
  });

  it("prevents page scroll on modified Space without opening the menu", () => {
    let fired = false;
    const onContextMenu = () => {
      fired = true;
    };
    document.addEventListener("contextmenu", onContextMenu);

    render(
      <TimedEventCard
        displayMode="saved"
        event={createEvent()}
        motionMode="idle"
        position={position}
      />,
    );

    const card = screen.getByRole("button");
    for (const modifier of ["shiftKey", "ctrlKey", "altKey", "metaKey"]) {
      const notCancelled = fireEvent.keyDown(card, {
        key: " ",
        code: "Space",
        [modifier]: true,
      });
      expect(notCancelled).toBe(false);
    }
    expect(fired).toBe(false);

    document.removeEventListener("contextmenu", onContextMenu);
  });

  it("does not record edit-open when Space is pressed on a saved event", () => {
    const track = spyOn(Track, "track");
    const onEventKeyDown = mock(() => {});

    render(
      <TimedEventCard
        displayMode="saved"
        event={createEvent()}
        motionMode="idle"
        onEventKeyDown={onEventKeyDown}
        position={position}
      />,
    );

    fireEvent.keyDown(screen.getByRole("button"), { key: " ", code: "Space" });

    expect(onEventKeyDown).not.toHaveBeenCalled();
    const editOpen = track.mock.calls.filter(
      ([name, props]) =>
        name === "shortcut_invoked" &&
        (props as { shortcut_id?: string }).shortcut_id === "edit-open",
    );
    expect(editOpen).toHaveLength(0);
    track.mockRestore();
  });

  it("records edit-open when Enter opens a timed event", () => {
    const track = spyOn(Track, "track");

    render(
      <TimedEventCard
        displayMode="saved"
        event={createEvent()}
        motionMode="idle"
        onEventKeyDown={mock()}
        position={position}
      />,
    );

    fireEvent.keyDown(screen.getByRole("button"), { key: "Enter" });

    const recorded = track.mock.calls.filter(
      ([name, props]) =>
        name === "shortcut_invoked" &&
        (props as { shortcut_id?: string }).shortcut_id === "edit-open",
    );
    expect(recorded).toHaveLength(1);
    track.mockRestore();
  });

  it("announces recurring timed events", () => {
    render(
      <TimedEventCard
        displayMode="saved"
        event={createEvent({
          recurrence: {
            eventId: "series-1",
            rule: ["RRULE:FREQ=WEEKLY"],
          },
        })}
        motionMode="idle"
        position={position}
      />,
    );

    expect(
      screen.getByRole("button", {
        name: "Recurring Timed event: Planning block, 9 - 10 AM",
      }),
    ).toBeInTheDocument();
  });

  it("places the repeat indicator bottom-right", () => {
    const { container } = render(
      <TimedEventCard
        displayMode="saved"
        event={createEvent({
          recurrence: { eventId: "series-1", rule: ["RRULE:FREQ=WEEKLY"] },
        })}
        motionMode="idle"
        position={position}
      />,
    );
    const icon = container.querySelector('svg[class*="right-1"]');

    // Positioned bottom-right (not the old bottom-left), and no longer the
    // hardcoded white fg color.
    expect(icon).not.toBeNull();
    const iconClass = icon?.getAttribute("class") ?? "";
    expect(iconClass).not.toContain("left-1");
    expect(iconClass).not.toContain("text-muted");
  });

  it("tints the repeat indicator with the same readable foreground as the title in each theme", () => {
    const restoreTheme = useThemeStore.getState().theme;
    try {
      for (const themeName of ["dark-abyss", "light-beach"] as const) {
        act(() => {
          useThemeStore.setState({ theme: themeName });
        });

        const { container, unmount } = render(
          <TimedEventCard
            displayMode="saved"
            event={createEvent({
              color: "slate",
              endDate: "2099-01-15T10:00:00.000Z",
              recurrence: { eventId: "series-1", rule: ["RRULE:FREQ=WEEKLY"] },
              startDate: "2099-01-15T09:00:00.000Z",
            })}
            motionMode="idle"
            position={position}
          />,
        );
        const content = container.querySelector(
          `[${EVENT_CONTENT_ATTRIBUTE}="true"]`,
        );
        expect(content).not.toBeNull();
        const icon = container.querySelector(
          'svg[class*="right-1"]',
        ) as SVGElement | null;
        expect(icon).not.toBeNull();
        // jsdom often reports inherited text as CanvasText on `getComputedStyle`;
        // the card sets an explicit inline `color` on the content wrapper.
        expect(
          tinycolor.equals(
            (content as HTMLElement).style.color,
            icon?.getAttribute("fill") ?? "",
          ),
        ).toBe(true);
        unmount();

        const { container: allDayContainer, unmount: unmountAllDay } = render(
          <AllDayEventCard
            event={createEvent({
              color: "slate",
              endDate: "2099-01-16",
              isAllDay: true,
              recurrence: { eventId: "series-1", rule: ["RRULE:FREQ=WEEKLY"] },
              startDate: "2099-01-15",
            })}
            isPlaceholder={false}
            position={position}
          />,
        );
        const title = screen.getByText("Planning block") as HTMLElement;
        const allDayIcon = allDayContainer.querySelector(
          'svg[class*="right-1"]',
        ) as SVGElement | null;
        expect(allDayIcon).not.toBeNull();
        expect(
          tinycolor.equals(
            title.style.color,
            allDayIcon?.getAttribute("fill") ?? "",
          ),
        ).toBe(true);
        unmountAllDay();
      }
    } finally {
      act(() => {
        useThemeStore.setState({ theme: restoreTheme });
      });
    }
  });

  it("shows the repeat indicator on a 15-minute recurring event despite its small rendered height", () => {
    // A true 15-minute event lays out shorter than a taller one resized down to
    // 15 minutes; the icon used to be gated on rendered pixel height, so the two
    // disagreed. Gating on duration makes any 15-minute recurring event qualify.
    const { container } = render(
      <TimedEventCard
        displayMode="saved"
        event={createEvent({
          endDate: "2024-01-15T09:15:00.000Z",
          recurrence: { eventId: "series-1", rule: ["RRULE:FREQ=WEEKLY"] },
          startDate: "2024-01-15T09:00:00.000Z",
        })}
        motionMode="idle"
        // A short height that fell below the old pixel-height threshold.
        position={{ ...position, height: 18 }}
      />,
    );

    expect(container.querySelector('svg[class*="right-1"]')).not.toBeNull();
  });

  it("shows the repeat indicator on a recurring draft preview", () => {
    // The draft preview should reflect the future reality: once a draft has a
    // recurrence rule, its card renders the repeat icon immediately (drafts are
    // not placeholders, so they are not excluded from the indicator).
    const { container } = render(
      <TimedEventCard
        displayMode="draft"
        event={createEvent({
          _id: undefined,
          recurrence: { rule: ["RRULE:FREQ=WEEKLY"] },
        })}
        motionMode="idle"
        position={position}
      />,
    );

    expect(container.querySelector('svg[class*="right-1"]')).not.toBeNull();
  });

  it("hides the repeat indicator on a too-narrow event", () => {
    const { container } = render(
      <TimedEventCard
        displayMode="saved"
        event={createEvent({
          recurrence: { eventId: "series-1", rule: ["RRULE:FREQ=WEEKLY"] },
        })}
        motionMode="idle"
        // Below the width gate: too cramped to place the icon without crowding.
        position={{ ...position, width: 30 }}
      />,
    );

    expect(container.querySelector('svg[class*="right-1"]')).toBeNull();
  });

  it("renders all-day event details and interaction attributes", () => {
    render(
      <AllDayEventCard
        event={createEvent({
          isAllDay: true,
          title: "Conference",
        })}
        interactionAttributes={{
          "data-week-interaction-event-id": "event-2",
          "data-week-interaction-event-type": "all-day",
        }}
        isPlaceholder={false}
        position={position}
      />,
    );

    const card = screen.getByRole("button", {
      name: "All-day event: Conference",
    });
    expect(card).not.toHaveAttribute("aria-disabled");
    expect(card).toHaveAttribute("data-week-interaction-event-id", "event-2");
    expect(card).toHaveAttribute("data-week-interaction-event-type", "all-day");
    expect(screen.getByText("Conference")).toBeInTheDocument();
  });

  it("paints a merged all-day card with a whole-card gradient across its calendars", () => {
    render(
      <AllDayEventCard
        calendarIdentity={{
          name: "Work",
          backgroundColor: "#3b82f6",
          otherCopies: [
            { label: "ahab@gmail.com", backgroundColor: "#ef4444" },
          ],
        }}
        event={createEvent({
          isAllDay: true,
          startDate: "2099-01-15",
          endDate: "2099-01-16",
          title: "Conference",
        })}
        isPlaceholder={false}
        position={position}
      />,
    );

    const card = screen.getByRole("button", {
      name: "All-day event: Conference, Work calendar, also on ahab@gmail.com",
    });
    expect(card.style.getPropertyValue("--event-bg-image")).toBe(
      "linear-gradient(135deg, #3b82f6, #ef4444)",
    );
    expect(card.style.getPropertyValue("--event-hover-bg-image")).toBe(
      `linear-gradient(135deg, ${brighten("#3b82f6")}, ${brighten("#ef4444")})`,
    );
    expect(card).toHaveClass("bg-(image:--event-bg-image)");
    expect(card.firstElementChild).toHaveTextContent("Conference");
  });

  it("keeps all-day event keyboard activation from reaching parent shortcuts", () => {
    const onEventKeyDown = mock();
    const onParentKeyDown = mock();

    render(
      // biome-ignore lint/a11y/noStaticElementInteractions: test wrapper simulates a parent shortcut listener.
      <div onKeyDown={onParentKeyDown}>
        <AllDayEventCard
          event={createEvent({
            isAllDay: true,
            title: "Conference",
          })}
          isPlaceholder={false}
          onEventKeyDown={onEventKeyDown}
          position={position}
        />
      </div>,
    );

    fireEvent.keyDown(screen.getByRole("button"), { key: "Enter" });

    expect(onEventKeyDown).toHaveBeenCalledTimes(1);
    expect(onParentKeyDown).not.toHaveBeenCalled();
  });

  it("records edit-open when Enter opens an all-day event", () => {
    const track = spyOn(Track, "track");

    render(
      <AllDayEventCard
        event={createEvent({ isAllDay: true, title: "Conference" })}
        isPlaceholder={false}
        onEventKeyDown={mock()}
        position={position}
      />,
    );

    fireEvent.keyDown(screen.getByRole("button"), { key: "Enter" });

    const recorded = track.mock.calls.filter(
      ([name, props]) =>
        name === "shortcut_invoked" &&
        (props as { shortcut_id?: string }).shortcut_id === "edit-open",
    );
    expect(recorded).toHaveLength(1);
    track.mockRestore();
  });

  it("places the all-day repeat indicator bottom-right", () => {
    const { container } = render(
      <AllDayEventCard
        event={createEvent({
          isAllDay: true,
          recurrence: { eventId: "series-1", rule: ["RRULE:FREQ=WEEKLY"] },
        })}
        isPlaceholder={false}
        position={position}
      />,
    );
    const icon = container.querySelector('svg[class*="right-1"]');

    // Matches the timed card: bottom-right, and no longer the fixed white fg
    // color on the left.
    expect(icon).not.toBeNull();
    const iconClass = icon?.getAttribute("class") ?? "";
    expect(iconClass).toContain("bottom-0.5");
    expect(iconClass).not.toContain("text-muted");
  });

  it("announces recurring all-day events", () => {
    render(
      <AllDayEventCard
        event={createEvent({
          isAllDay: true,
          recurrence: {
            eventId: "series-1",
            rule: ["RRULE:FREQ=WEEKLY"],
          },
        })}
        isPlaceholder={false}
        position={position}
      />,
    );

    expect(
      screen.getByRole("button", {
        name: "Recurring All-day event: Planning block",
      }),
    ).toBeInTheDocument();
  });

  it("uses calendar-colored focus chrome instead of the theme accent ring", () => {
    render(
      <TimedEventCard
        displayMode="saved"
        event={createEvent({
          startDate: "2099-01-15T09:00:00.000Z",
          endDate: "2099-01-15T10:00:00.000Z",
        })}
        focusColor="#616161"
        motionMode="idle"
        position={position}
      />,
    );

    const card = screen.getByRole("button", {
      name: "Timed event: Planning block, 9 - 10 AM",
    });
    expect(card.style.getPropertyValue("--event-focus-color")).toBe(
      resolveEventFocusIndicatorColor("#616161", getEventPalette().base),
    );
    expect(card.className).not.toContain("ring-accent");
    expect(card.className).toContain(
      "focus-visible:outline-(--event-focus-color)",
    );
    expect(card.className).toContain("focus-visible:outline-2");
  });

  it("paints start/end edge focus outside the card with a fill-aware indicator", () => {
    const event = createEvent({
      startDate: "2099-01-15T09:00:00.000Z",
      endDate: "2099-01-15T10:00:00.000Z",
    });
    useEdgeFocusStore.setState({
      eventId: event._id!,
      edge: "startDate",
      announcement: "Editing start time",
    });

    render(
      <TimedEventCard
        displayMode="saved"
        event={event}
        focusColor="#616161"
        motionMode="idle"
        position={position}
      />,
    );

    const card = screen.getByRole("button", {
      name: /editing start time/,
    });
    const indicator = resolveEventFocusIndicatorColor(
      "#616161",
      getEventPalette().base,
    );
    expect(card).toHaveAttribute("data-edge-focus", "startDate");
    expect(card.style.boxShadow).toContain(`0 -4px 0 0 ${indicator}`);
    expect(card.className).toContain("focus-visible:outline-none");
    expect(card.className).not.toContain("ring-accent");
    expect(card.className).not.toContain("bg-accent");
  });

  it("keeps a short timed title readable while an edge is focused", () => {
    const event = createEvent({
      startDate: "2099-01-15T09:00:00.000Z",
      endDate: "2099-01-15T09:15:00.000Z",
      title: "Do drops",
    });
    useEdgeFocusStore.setState({
      eventId: event._id!,
      edge: "startDate",
      announcement: "Editing start time",
    });

    render(
      <TimedEventCard
        displayMode="saved"
        event={event}
        focusColor="#616161"
        motionMode="idle"
        position={{ ...position, height: COMPACT_EVENT_MAX_HEIGHT }}
      />,
    );

    expect(screen.getByText("Do drops")).toBeInTheDocument();
    const card = screen.getByRole("button", { name: /Do drops/ });
    const indicator = resolveEventFocusIndicatorColor(
      "#616161",
      getEventPalette().base,
    );
    expect(card).toHaveAttribute("data-edge-focus", "startDate");
    // Outside shadow, not an inset accent bar covering the title.
    expect(card.style.boxShadow).toContain(`0 -4px 0 0 ${indicator}`);
    expect(card.querySelector("[data-edge-focus]")).toBeNull();
  });

  it("paints all-day edge focus with the calendar color on the left/right", () => {
    const event = createEvent({
      isAllDay: true,
      title: "Conference",
    });
    useEdgeFocusStore.setState({
      eventId: event._id!,
      edge: "endDate",
      announcement: "Editing end time",
    });

    render(
      <AllDayEventCard
        event={event}
        focusColor="#3b82f6"
        isPlaceholder={false}
        position={position}
      />,
    );

    const card = screen.getByRole("button", {
      name: /editing end date/,
    });
    const indicator = card.style.getPropertyValue("--event-focus-color");
    expect(card).toHaveAttribute("data-edge-focus", "endDate");
    expect(card.style.boxShadow).toContain(`4px 0 0 0 ${indicator}`);
    expect(card.className).not.toContain("ring-accent");
  });

  it("renders a hidden timed event as a nameless strip that still opens on Enter", () => {
    const onEventKeyDown = mock();

    render(
      <TimedEventCard
        displayMode="saved"
        event={createEvent({
          startDate: "2099-01-15T09:00:00.000Z",
          endDate: "2099-01-15T10:00:00.000Z",
        })}
        isHidden
        motionMode="idle"
        onEventKeyDown={onEventKeyDown}
        position={{ ...position, width: HIDDEN_EVENT_STRIP_WIDTH }}
      />,
    );

    const card = screen.getByRole("button", {
      name: "Hidden Timed event: Planning block, 9 - 10 AM",
    });
    expect(parseFloat(card.style.width)).toBe(HIDDEN_EVENT_STRIP_WIDTH);
    expect(card.style.opacity).toBe("0.6");
    expect(card).toHaveAttribute("title", "Planning block");
    expect(screen.queryByText("Planning block")).not.toBeInTheDocument();

    fireEvent.keyDown(card, { key: "Enter" });
    expect(onEventKeyDown).toHaveBeenCalledTimes(1);
  });

  describe("guest reply styling", () => {
    const hostAttendees = [
      {
        email: "host@example.com",
        displayName: null,
        responseStatus: "accepted" as const,
      },
      {
        email: "guest@example.com",
        displayName: null,
        responseStatus: "needsAction" as const,
      },
    ];

    it("shows awaiting outline, opacity, and label on timed cards", () => {
      render(
        <TimedEventCard
          displayMode="saved"
          event={createEvent({
            organizer: { email: "host@example.com", displayName: null },
            attendees: hostAttendees,
            startDate: "2099-01-15T09:00:00.000Z",
            endDate: "2099-01-15T10:00:00.000Z",
          })}
          guestResponse="awaiting"
          motionMode="idle"
          position={position}
        />,
      );

      const card = screen.getByRole("button", {
        name: /^Awaiting reply:/,
      });
      expect(card.className).toContain("outline-dashed");
      expect(card.style.opacity).toBe("0.7");
    });

    it("shows tentative outline without reduced opacity on timed cards", () => {
      render(
        <TimedEventCard
          displayMode="saved"
          event={createEvent({
            organizer: { email: "host@example.com", displayName: null },
            attendees: [
              {
                email: "host@example.com",
                displayName: null,
                responseStatus: "accepted",
              },
              {
                email: "guest@example.com",
                displayName: null,
                responseStatus: "tentative",
              },
            ],
            startDate: "2099-01-15T09:00:00.000Z",
            endDate: "2099-01-15T10:00:00.000Z",
          })}
          guestResponse="tentative"
          motionMode="idle"
          position={position}
        />,
      );

      const card = screen.getByRole("button", { name: /^Tentative:/ });
      expect(card.className).toContain("outline-dashed");
      expect(card.style.opacity).toBe("");
    });

    it("dims all-declined timed cards without an outline", () => {
      render(
        <TimedEventCard
          displayMode="saved"
          event={createEvent({
            organizer: { email: "host@example.com", displayName: null },
            attendees: [
              {
                email: "host@example.com",
                displayName: null,
                responseStatus: "accepted",
              },
              {
                email: "guest@example.com",
                displayName: null,
                responseStatus: "declined",
              },
            ],
            startDate: "2099-01-15T09:00:00.000Z",
            endDate: "2099-01-15T10:00:00.000Z",
          })}
          guestResponse="declined"
          motionMode="idle"
          position={position}
        />,
      );

      const card = screen.getByRole("button", { name: /^Declined:/ });
      expect(card.className).not.toContain("outline-dashed");
      expect(card.style.opacity).toBe("0.5");
    });

    it("leaves accepted-guest timed cards unchanged", () => {
      render(
        <TimedEventCard
          displayMode="saved"
          event={createEvent({
            organizer: { email: "host@example.com", displayName: null },
            attendees: [
              {
                email: "host@example.com",
                displayName: null,
                responseStatus: "accepted",
              },
              {
                email: "guest@example.com",
                displayName: null,
                responseStatus: "accepted",
              },
            ],
            startDate: "2099-01-15T09:00:00.000Z",
            endDate: "2099-01-15T10:00:00.000Z",
          })}
          guestResponse={null}
          motionMode="idle"
          position={position}
        />,
      );

      const card = screen.getByRole("button", {
        name: "Timed event: Planning block, 9 - 10 AM",
      });
      expect(card.className).not.toContain("outline-dashed");
      expect(card.style.opacity).toBe("");
    });

    it("does not style timed cards when the host is an invitee", () => {
      render(
        <TimedEventCard
          displayMode="saved"
          event={createEvent({
            organizer: { email: "other@example.com", displayName: null },
            attendees: hostAttendees,
            startDate: "2099-01-15T09:00:00.000Z",
            endDate: "2099-01-15T10:00:00.000Z",
          })}
          guestResponse={null}
          motionMode="idle"
          position={position}
        />,
      );

      const card = screen.getByRole("button", {
        name: "Timed event: Planning block, 9 - 10 AM",
      });
      expect(card.className).not.toContain("outline-dashed");
    });

    it("shows awaiting outline, opacity, and label on all-day cards", () => {
      render(
        <AllDayEventCard
          event={createEvent({
            isAllDay: true,
            organizer: { email: "host@example.com", displayName: null },
            attendees: hostAttendees,
          })}
          guestResponse="awaiting"
          isPlaceholder={false}
          position={position}
        />,
      );

      const card = screen.getByRole("button", {
        name: /^Awaiting reply:/,
      });
      expect(card.className).toContain("outline-dashed");
      expect(card.style.opacity).toBe("0.7");
    });

    it("shows tentative outline without reduced opacity on all-day cards", () => {
      render(
        <AllDayEventCard
          event={createEvent({
            isAllDay: true,
            organizer: { email: "host@example.com", displayName: null },
            attendees: [
              {
                email: "host@example.com",
                displayName: null,
                responseStatus: "accepted",
              },
              {
                email: "guest@example.com",
                displayName: null,
                responseStatus: "tentative",
              },
            ],
          })}
          guestResponse="tentative"
          isPlaceholder={false}
          position={position}
        />,
      );

      const card = screen.getByRole("button", { name: /^Tentative:/ });
      expect(card.className).toContain("outline-dashed");
      expect(card.style.opacity).toBe("");
    });

    it("dims all-declined all-day cards without an outline", () => {
      render(
        <AllDayEventCard
          event={createEvent({
            isAllDay: true,
            organizer: { email: "host@example.com", displayName: null },
            attendees: [
              {
                email: "host@example.com",
                displayName: null,
                responseStatus: "accepted",
              },
              {
                email: "guest@example.com",
                displayName: null,
                responseStatus: "declined",
              },
            ],
          })}
          guestResponse="declined"
          isPlaceholder={false}
          position={position}
        />,
      );

      const card = screen.getByRole("button", { name: /^Declined:/ });
      expect(card.className).not.toContain("outline-dashed");
      expect(card.style.opacity).toBe("0.5");
    });

    it("leaves accepted-guest all-day cards unchanged", () => {
      render(
        <AllDayEventCard
          event={createEvent({
            isAllDay: true,
            title: "Conference",
            organizer: { email: "host@example.com", displayName: null },
            attendees: [
              {
                email: "host@example.com",
                displayName: null,
                responseStatus: "accepted",
              },
              {
                email: "guest@example.com",
                displayName: null,
                responseStatus: "accepted",
              },
            ],
          })}
          guestResponse={null}
          isPlaceholder={false}
          position={position}
        />,
      );

      const card = screen.getByRole("button", {
        name: "All-day event: Conference",
      });
      expect(card.className).not.toContain("outline-dashed");
      expect(card.style.opacity).toBe("");
    });
  });

  it("renders a hidden all-day event as a nameless strip that still opens on Enter", () => {
    const onEventKeyDown = mock();

    render(
      <AllDayEventCard
        event={createEvent({
          isAllDay: true,
          title: "Conference",
        })}
        isHidden
        isPlaceholder={false}
        onEventKeyDown={onEventKeyDown}
        position={{ ...position, width: HIDDEN_EVENT_STRIP_WIDTH }}
      />,
    );

    const card = screen.getByRole("button", {
      name: "Hidden All-day event: Conference",
    });
    expect(parseFloat(card.style.width)).toBe(HIDDEN_EVENT_STRIP_WIDTH);
    expect(card.style.opacity).toBe("0.6");
    expect(card).toHaveAttribute("title", "Conference");
    expect(screen.queryByText("Conference")).not.toBeInTheDocument();

    fireEvent.keyDown(card, { key: "Enter" });
    expect(onEventKeyDown).toHaveBeenCalledTimes(1);
  });

  describe("location", () => {
    const renderEvent = (height: number, location?: string) =>
      render(
        <TimedEventCard
          displayMode="saved"
          event={createEvent({
            startDate: "2099-10-31T18:00:00.000Z",
            endDate: "2099-10-31T19:30:00.000Z",
            location,
          })}
          motionMode="idle"
          position={{ ...position, height }}
        />,
      );

    it("marks an event with a location with a map pin, not the text", () => {
      const { container } = renderEvent(80, "Studio 5");
      expect(screen.queryByText("Studio 5")).not.toBeInTheDocument();
      expect(container.querySelector("svg")).not.toBeNull();
    });

    it("shows the same pin on a short event", () => {
      const { container } = renderEvent(20, "Studio 5");
      expect(container.querySelector("svg")).not.toBeNull();
    });

    it("shows no pin when the event has no location", () => {
      const { container } = renderEvent(80);
      expect(container.querySelector("svg")).toBeNull();
    });
  });
});
