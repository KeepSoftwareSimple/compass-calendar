import {
  HotkeyManager,
  HotkeysProvider,
  resolveModifier,
} from "@tanstack/react-hotkeys";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { act, type PropsWithChildren } from "react";
import { pressKey } from "@web/__tests__/utils/keyboard.test.util";
import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";

process.env.PORT ??= "3000";

await import("@testing-library/jest-dom");
const { DatePicker } = await import("./DatePicker");

const wrapper = ({ children }: PropsWithChildren) => (
  <HotkeysProvider>{children}</HotkeysProvider>
);

const isMac = resolveModifier("Mod") === "Meta";
const pressGridMonthPrev = () => {
  const init = isMac
    ? { metaKey: true, altKey: true }
    : { ctrlKey: true, altKey: true };
  pressKey("j", { keyDownInit: init, keyUpInit: init });
};

beforeEach(() => {
  HotkeyManager.resetInstance();
});

afterEach(() => {
  HotkeyManager.resetInstance();
});

describe("DatePicker captionPicker", () => {
  it("steps the day grid month with Mod+Alt+J while the input is focused", async () => {
    render(
      <DatePicker
        captionPicker
        isOpen
        onCalendarClose={() => {}}
        onChange={() => {}}
        selected={new Date(2000, 0, 15)}
        view="grid"
        withTodayButton={false}
      />,
      { wrapper },
    );

    const input = document.querySelector<HTMLInputElement>(
      ".react-datepicker__input-container input",
    );
    expect(input).toBeTruthy();
    act(() => input?.focus());

    expect(screen.getByText("Jan 2000")).toBeInTheDocument();
    act(() => {
      pressGridMonthPrev();
    });

    await waitFor(() => {
      expect(screen.getByText("Dec 1999")).toBeInTheDocument();
    });
  });

  it("keeps the popover open when a year is picked with a life-style onChange", async () => {
    const user = userEvent.setup();
    let calendarOpen = true;
    const onChange = mock((date: Date | null) => {
      if (date) calendarOpen = false;
    });

    render(
      <DatePicker
        captionPicker
        isOpen={calendarOpen}
        maxDate={new Date(2026, 0, 1)}
        minDate={new Date(1900, 0, 1)}
        onCalendarClose={() => {
          calendarOpen = false;
        }}
        onChange={onChange}
        open={calendarOpen}
        selected={new Date(2000, 0, 15)}
        view="grid"
        withTodayButton={false}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: /choose month and year/i }),
    );
    await user.click(screen.getByText("1995"));

    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText(/Select month,/)).toBeInTheDocument();
  });

  it("opens year grid from the caption and returns to days after month pick", async () => {
    const user = userEvent.setup();
    const onChange = mock(() => {});
    const onSelect = mock(() => {});
    const maxDate = new Date(2026, 0, 1);
    const minDate = new Date(1900, 0, 1);

    render(
      <DatePicker
        captionPicker
        isOpen
        maxDate={maxDate}
        minDate={minDate}
        onCalendarClose={() => {}}
        onChange={onChange}
        onSelect={onSelect}
        open
        selected={new Date(2000, 0, 15)}
        view="grid"
        withTodayButton={false}
      />,
    );

    const captionButton = screen.getByRole("button", {
      name: /choose month and year/i,
    });
    expect(captionButton.className).toMatch(/border/);

    await user.click(captionButton);

    const visiblePickerYears = () =>
      [
        ...document.querySelectorAll<HTMLElement>(
          ".react-datepicker__year-text",
        ),
      ]
        .map((el) => Number.parseInt(el.textContent ?? "", 10))
        .filter((y) => Number.isFinite(y));

    expect(screen.getByText("Years 1981 to 2000")).toBeInTheDocument();
    expect(visiblePickerYears()).toEqual([
      ...Array.from({ length: 20 }, (_, index) => 1981 + index),
    ]);

    await user.click(screen.getByText("1995"));

    expect(onChange).not.toHaveBeenCalled();
    expect(onSelect).not.toHaveBeenCalled();
    expect(screen.getByText("Jun")).toBeInTheDocument();

    await user.click(screen.getByText("Jun"));

    expect(onChange).not.toHaveBeenCalled();
    expect(onSelect).not.toHaveBeenCalled();
    expect(screen.getByText("15")).toBeInTheDocument();

    fireEvent.click(screen.getByText("15"));
    expect(onSelect).toHaveBeenCalled();
  });

  it("shows the same range caption as painted year cells for a distant birth year", async () => {
    const user = userEvent.setup();
    render(
      <DatePicker
        captionPicker
        isOpen
        maxDate={new Date(2026, 0, 1)}
        minDate={new Date(1900, 0, 1)}
        onCalendarClose={() => {}}
        onChange={() => {}}
        open
        selected={new Date(1993, 8, 14)}
        view="grid"
        withTodayButton={false}
      />,
      { wrapper },
    );

    const visiblePickerYears = () =>
      [
        ...document.querySelectorAll<HTMLElement>(
          ".react-datepicker__year-text",
        ),
      ]
        .map((el) => Number.parseInt(el.textContent ?? "", 10))
        .filter((y) => Number.isFinite(y));

    await user.click(
      screen.getByRole("button", { name: /choose month and year/i }),
    );
    const years = visiblePickerYears();
    expect(years[0]).toBe(1981);
    expect(years.at(-1)).toBe(2000);
    expect(screen.getByText("Years 1981 to 2000")).toBeInTheDocument();
  });

  it("updates the year-range caption when paging backward", async () => {
    const user = userEvent.setup();
    render(
      <DatePicker
        captionPicker
        isOpen
        maxDate={new Date(2026, 0, 1)}
        minDate={new Date(1900, 0, 1)}
        onCalendarClose={() => {}}
        onChange={() => {}}
        open
        selected={new Date(2000, 0, 15)}
        view="grid"
        withTodayButton={false}
      />,
      { wrapper },
    );

    await user.click(
      screen.getByRole("button", { name: /choose month and year/i }),
    );
    expect(screen.getByText("Years 1981 to 2000")).toBeInTheDocument();
    const visiblePickerYears = () =>
      [
        ...document.querySelectorAll<HTMLElement>(
          ".react-datepicker__year-text",
        ),
      ]
        .map((el) => Number.parseInt(el.textContent ?? "", 10))
        .filter((y) => Number.isFinite(y));

    await user.click(screen.getByRole("button", { name: "Previous years" }));
    expect(visiblePickerYears()[0]).toBe(1961);
    expect(visiblePickerYears().at(-1)).toBe(1980);
    expect(screen.getByText("Years 1961 to 1980")).toBeInTheDocument();
  });

  it("keeps the visible-day prefix on day aria labels after month navigation", async () => {
    render(
      <DatePicker
        captionPicker
        isOpen
        onCalendarClose={() => {}}
        onChange={() => {}}
        selected={new Date(2000, 0, 15)}
        view="grid"
        withTodayButton={false}
      />,
      { wrapper },
    );

    expect(screen.getByLabelText(/^15, /)).toBeInTheDocument();

    act(() => {
      pressGridMonthPrev();
    });

    await waitFor(() => {
      expect(screen.getByText("Dec 1999")).toBeInTheDocument();
    });

    expect(screen.getByLabelText(/^10, /)).toBeInTheDocument();
  });
});
