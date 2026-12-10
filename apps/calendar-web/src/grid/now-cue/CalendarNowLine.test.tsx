import { act, cleanup, render } from "@testing-library/react";
import { ZIndex } from "@web/common/constants/web.constants";
import { CalendarNowLine } from "@web/grid/now-cue/CalendarNowLine";
import { nowCueActions } from "@web/grid/now-cue/now-cue.store";
import { afterEach, describe, expect, it } from "bun:test";

const renderLine = () =>
  render(
    <CalendarNowLine
      columnCount={1}
      columnIndex={0}
      effectiveTimeZone="UTC"
      showWeekColumnTimeLabel={false}
    />,
  );

describe("CalendarNowLine", () => {
  afterEach(() => {
    cleanup();
    nowCueActions.resetForTests();
  });

  it("rises above event cards only while the now cue pulses", () => {
    const { container } = renderLine();
    const line = container.firstElementChild as HTMLElement;
    expect(line.style.zIndex).toBe(String(ZIndex.LAYER_2));

    act(() => {
      nowCueActions.pulse();
    });
    expect(line.style.zIndex).toBe(String(ZIndex.MAX));
  });
});
