import { fireEvent, render, screen } from "@testing-library/react";
import { type FC, useRef } from "react";
import { useHorizontalNavigation } from "@web/common/hooks/useHorizontalNavigation";
import { describe, expect, it, mock } from "bun:test";

const Harness: FC<{
  onNext: () => void;
  onPrevious: () => void;
  vertical?: boolean;
}> = ({ onNext, onPrevious, vertical }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  useHorizontalNavigation({ containerRef, onNext, onPrevious, vertical });

  return <section ref={containerRef} aria-label="Calendar" />;
};

describe("useHorizontalNavigation", () => {
  it("navigates once when a horizontal gesture crosses the threshold", () => {
    const onNext = mock();
    render(<Harness onNext={onNext} onPrevious={mock()} />);

    const calendar = screen.getByRole("region", { name: "Calendar" });
    fireEvent.wheel(calendar, { deltaX: 35, deltaY: 2 });
    fireEvent.wheel(calendar, { deltaX: 35, deltaY: 2 });
    fireEvent.wheel(calendar, { deltaX: 100, deltaY: 2 });

    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it("navigates backward for a leftward gesture", () => {
    const onPrevious = mock();
    render(<Harness onNext={mock()} onPrevious={onPrevious} />);

    fireEvent.wheel(screen.getByRole("region", { name: "Calendar" }), {
      deltaX: -70,
      deltaY: 0,
    });

    expect(onPrevious).toHaveBeenCalledTimes(1);
  });

  it("ignores the decaying momentum tail after navigating", () => {
    const onNext = mock();
    render(<Harness onNext={onNext} onPrevious={mock()} />);

    const calendar = screen.getByRole("region", { name: "Calendar" });
    fireEvent.wheel(calendar, { deltaX: 70, deltaY: 0 });
    // macOS momentum events: same direction, steadily decaying magnitude
    for (const deltaX of [60, 45, 30, 20, 12, 6, 2]) {
      fireEvent.wheel(calendar, { deltaX, deltaY: 0 });
    }

    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it("navigates again when a new swipe starts during the momentum tail", () => {
    const onNext = mock();
    render(<Harness onNext={onNext} onPrevious={mock()} />);

    const calendar = screen.getByRole("region", { name: "Calendar" });
    fireEvent.wheel(calendar, { deltaX: 70, deltaY: 0 });
    for (const deltaX of [40, 25, 12, 5]) {
      fireEvent.wheel(calendar, { deltaX, deltaY: 0 });
    }
    // Second swipe: magnitude jumps well above the dying tail
    fireEvent.wheel(calendar, { deltaX: 45, deltaY: 0 });
    fireEvent.wheel(calendar, { deltaX: 45, deltaY: 0 });

    expect(onNext).toHaveBeenCalledTimes(2);
  });

  it("navigates the other way when the tail is interrupted by an opposite swipe", () => {
    const onNext = mock();
    const onPrevious = mock();
    render(<Harness onNext={onNext} onPrevious={onPrevious} />);

    const calendar = screen.getByRole("region", { name: "Calendar" });
    fireEvent.wheel(calendar, { deltaX: 70, deltaY: 0 });
    fireEvent.wheel(calendar, { deltaX: 30, deltaY: 0 });
    fireEvent.wheel(calendar, { deltaX: -70, deltaY: 0 });

    expect(onNext).toHaveBeenCalledTimes(1);
    expect(onPrevious).toHaveBeenCalledTimes(1);
  });

  it("does not hijack vertical scrolling or pinch zoom", () => {
    const onNext = mock();
    const onPrevious = mock();
    render(<Harness onNext={onNext} onPrevious={onPrevious} />);

    const calendar = screen.getByRole("region", { name: "Calendar" });
    fireEvent.wheel(calendar, { deltaX: 20, deltaY: 80 });
    fireEvent.wheel(calendar, { ctrlKey: true, deltaX: 80, deltaY: 0 });

    expect(onNext).not.toHaveBeenCalled();
    expect(onPrevious).not.toHaveBeenCalled();
  });

  it("preserves horizontal scrolling inside an overflowing calendar area", () => {
    const onNext = mock();
    render(<Harness onNext={onNext} onPrevious={mock()} />);

    const calendar = screen.getByRole("region", { name: "Calendar" });
    const scrollArea = document.createElement("div");
    Object.defineProperties(scrollArea, {
      clientWidth: { value: 100 },
      scrollWidth: { value: 200 },
    });
    calendar.append(scrollArea);

    fireEvent.wheel(scrollArea, { deltaX: 80, deltaY: 0 });

    expect(onNext).not.toHaveBeenCalled();
  });

  it("pages on a vertical swipe only when asked, and once per swipe", () => {
    const onNext = mock();
    const onPrevious = mock();
    render(<Harness onNext={onNext} onPrevious={onPrevious} vertical />);

    const calendar = screen.getByRole("region", { name: "Calendar" });
    for (const deltaY of [30, 60, 80, 40, 12, 3]) {
      fireEvent.wheel(calendar, { deltaX: 0, deltaY });
    }
    expect(onNext).toHaveBeenCalledTimes(1);

    fireEvent.wheel(calendar, { deltaX: 0, deltaY: -70 });
    expect(onPrevious).toHaveBeenCalledTimes(1);
  });

  it("keeps one swipe to one page when turning it blocks the browser", async () => {
    // The page turn takes longer than the idle gap; the rest of the swipe is
    // already queued, with the times it really happened.
    const onNext = mock();
    render(<Harness onNext={onNext} onPrevious={mock()} />);
    const calendar = screen.getByRole("region", { name: "Calendar" });
    const at = (timeStamp: number, deltaX: number) => {
      const event = new WheelEvent("wheel", { bubbles: true, deltaX });
      Object.defineProperty(event, "timeStamp", { value: timeStamp });
      return event;
    };

    fireEvent(calendar, at(1000, 70));
    await new Promise((resolve) => setTimeout(resolve, 200));
    fireEvent(calendar, at(1016, 80));
    fireEvent(calendar, at(1032, 60));
    expect(onNext).toHaveBeenCalledTimes(1);

    fireEvent(calendar, at(1300, 70));
    expect(onNext).toHaveBeenCalledTimes(2);
  });

  it("leaves vertical scrolling to an area that scrolls", () => {
    const onNext = mock();
    render(<Harness onNext={onNext} onPrevious={mock()} vertical />);
    const calendar = screen.getByRole("region", { name: "Calendar" });
    const scrollArea = document.createElement("div");
    scrollArea.style.overflowY = "auto";
    Object.defineProperties(scrollArea, {
      clientHeight: { value: 100 },
      scrollHeight: { value: 200 },
    });
    calendar.append(scrollArea);

    fireEvent.wheel(scrollArea, { deltaX: 0, deltaY: 80 });

    expect(onNext).not.toHaveBeenCalled();
  });
});
