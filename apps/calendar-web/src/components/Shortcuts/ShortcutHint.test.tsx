import { act, cleanup, render, screen } from "@testing-library/react";
import { ShortcutHint } from "@web/components/Shortcuts/ShortcutHint";
import { ShortcutKeys } from "@web/components/Shortcuts/ShortcutKeys";
import { afterEach, describe, expect, it } from "bun:test";

const HELD = "c-keycap-held";

const key = (type: "keydown" | "keyup", init: KeyboardEventInit) =>
  act(() => {
    window.dispatchEvent(
      new KeyboardEvent(type, { bubbles: true, cancelable: true, ...init }),
    );
  });

const chip = (text: string) => {
  const element = screen.getByText(text);
  return element.classList.contains("c-keycap")
    ? element
    : (element.parentElement as HTMLElement);
};

describe("ShortcutHint held keys", () => {
  afterEach(() => {
    cleanup();
    act(() => {
      window.dispatchEvent(new Event("blur"));
    });
  });

  it("lights a keycap while its key is held and clears on release", () => {
    render(
      <>
        <ShortcutKeys keys="1" />
        <ShortcutKeys keys="2" />
      </>,
    );

    key("keydown", { key: "1", code: "Digit1" });
    expect(chip("1").classList.contains(HELD)).toBe(true);
    expect(chip("2").classList.contains(HELD)).toBe(false);

    key("keyup", { key: "1", code: "Digit1" });
    expect(chip("1").classList.contains(HELD)).toBe(false);
  });

  it("clears held keys on Escape and lights the Esc hint instead", () => {
    render(
      <>
        <ShortcutKeys keys="S" />
        <ShortcutHint>Esc</ShortcutHint>
      </>,
    );

    key("keydown", { key: "s", code: "KeyS" });
    expect(chip("S").classList.contains(HELD)).toBe(true);

    key("keydown", { key: "Escape", code: "Escape" });
    expect(chip("S").classList.contains(HELD)).toBe(false);
    expect(chip("Esc").classList.contains(HELD)).toBe(true);
  });

  it("matches a shifted digit and clears it when Shift lifts first", () => {
    render(<ShortcutHint>⇧ C</ShortcutHint>);
    render(<ShortcutKeys keys="1" />);

    key("keydown", { key: "Shift", code: "ShiftLeft", shiftKey: true });
    key("keydown", { key: "C", code: "KeyC", shiftKey: true });
    expect(chip("⇧ C").classList.contains(HELD)).toBe(true);
    key("keyup", { key: "c", code: "KeyC" });
    expect(chip("⇧ C").classList.contains(HELD)).toBe(false);

    key("keydown", { key: "!", code: "Digit1", shiftKey: true });
    expect(chip("1").classList.contains(HELD)).toBe(true);
    key("keyup", { key: "Shift", code: "ShiftLeft" });
    key("keyup", { key: "1", code: "Digit1" });
    expect(chip("1").classList.contains(HELD)).toBe(false);
  });

  it("ignores letters typed into a field", () => {
    render(<ShortcutKeys keys="S" />);
    const input = document.createElement("input");
    document.body.appendChild(input);
    input.focus();

    act(() => {
      input.dispatchEvent(
        new KeyboardEvent("keydown", { key: "s", code: "KeyS", bubbles: true }),
      );
    });
    expect(chip("S").classList.contains(HELD)).toBe(false);
    input.remove();
  });
});
