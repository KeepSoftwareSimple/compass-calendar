import { gesturePointerCursor } from "@web/grid/interaction/use-grid-pointer-gestures";
import { expect, it } from "bun:test";

it("shows a resize cursor for edges and a grab cursor for moves", () => {
  expect(gesturePointerCursor({ edge: "end", from: { row: "timed" } })).toBe(
    "ns-resize",
  );
  expect(
    gesturePointerCursor({ edge: "start", from: { row: "all-day" } }),
  ).toBe("ew-resize");
  expect(gesturePointerCursor({ from: { row: "timed" }, source: {} })).toBe(
    "grabbing",
  );
  expect(gesturePointerCursor({ from: { row: "timed" } })).toBeNull();
});
