import { pinPointToTimedGrid } from "@web/grid/interaction/grid-pointer-geometry";
import { describe, expect, it } from "bun:test";

const timed = { top: 100, bottom: 600, left: 50, right: 750 };
const column = { top: 100, bottom: 600, left: 150, right: 250 };

describe("pinPointToTimedGrid", () => {
  it("keeps a pointer below the grid on its last visible minute", () => {
    expect(pinPointToTimedGrid({ x: 400, y: 900 }, timed)).toEqual({
      x: 400,
      y: 599,
    });
  });

  it("leaves a free move above the grid alone so the all-day row still counts", () => {
    expect(pinPointToTimedGrid({ x: 400, y: 40 }, timed)).toEqual({
      x: 400,
      y: 40,
    });
  });

  it("holds a create or resize in its column and inside the grid", () => {
    expect(pinPointToTimedGrid({ x: 900, y: 40 }, timed, column)).toEqual({
      x: 249,
      y: 100,
    });
    expect(pinPointToTimedGrid({ x: 10, y: 800 }, timed, column)).toEqual({
      x: 150,
      y: 599,
    });
    expect(pinPointToTimedGrid({ x: 200, y: 300 }, timed, column)).toEqual({
      x: 200,
      y: 300,
    });
  });
});
