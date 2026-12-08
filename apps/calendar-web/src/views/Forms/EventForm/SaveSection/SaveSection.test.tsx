import { fireEvent, render, screen, within } from "@testing-library/react";
import { mockModuleForFile } from "@web/__tests__/utils/mock-module.test.util";
import * as trackModule from "@web/auth/posthog/track";
import {
  initialPointerHintState,
  usePointerHintStore,
} from "@web/shortcuts/keyboard-only/pointer-hint.store";
import { writeShortcutUsageProfile } from "@web/shortcuts/tips/shortcut-personalization.storage";
import { resetPointerIntentSessionForTests } from "@web/views/Week/pointer-intent/pointer-intent.session";
import { SaveSection } from "./SaveSection";
import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";

const track = mock();
mockModuleForFile("@web/auth/posthog/track", trackModule, { track });

describe("SaveSection save only this event", () => {
  it("is hidden unless the form offers it", () => {
    render(<SaveSection onSubmit={mock()} />);

    expect(
      screen.queryByRole("button", { name: "Save only this event" }),
    ).toBeNull();
  });

  it("saves through its own handler, not the primary Save", () => {
    const onSubmit = mock();
    const onSaveThisEventOnly = mock();
    render(
      <SaveSection
        onSubmit={onSubmit}
        onSaveThisEventOnly={onSaveThisEventOnly}
      />,
    );

    const saveThisOnly = screen.getByRole("button", {
      name: "Save only this event",
    });
    expect(saveThisOnly).toHaveAttribute(
      "aria-keyshortcuts",
      "Meta+Alt+Enter Control+Alt+Enter",
    );
    fireEvent.click(saveThisOnly);

    expect(onSaveThisEventOnly).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe("SaveSection layout", () => {
  it("renders a full-width primary Save control in the footer", () => {
    render(<SaveSection onSubmit={mock()} />);

    const save = screen.getByRole("button", { name: /save/i });
    expect(save).toHaveClass("c-button-save-bar");
    expect(save.closest("div")?.className).not.toContain("border-t");
  });

  it("shows the save shortcut keycaps inside the button, not in a tooltip", () => {
    render(<SaveSection onSubmit={mock()} />);

    const save = screen.getByRole("button", { name: "Save" });
    expect(save).toHaveAttribute(
      "aria-keyshortcuts",
      "Meta+Enter Control+Enter",
    );
    expect(within(save).getByTestId("enter-icon")).toBeTruthy();
    expect(screen.queryByRole("tooltip")).toBeNull();
  });
});

describe("SaveSection pointer teach", () => {
  beforeEach(() => {
    track.mockClear();
    resetPointerIntentSessionForTests();
    writeShortcutUsageProfile({ version: 2, actions: {}, shortcuts: {} });
    usePointerHintStore.setState(initialPointerHintState, true);
  });

  afterEach(() => {
    resetPointerIntentSessionForTests();
    usePointerHintStore.setState(initialPointerHintState, true);
  });

  it("pulses edit-save when save is clicked with the pointer", () => {
    const onSubmit = mock();
    render(<SaveSection onSubmit={onSubmit} />);

    fireEvent.click(screen.getByRole("button", { name: /save/i }), {
      detail: 1,
    });

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith(
      "pointer_hint_shown",
      expect.objectContaining({ shortcut_id: "edit-save" }),
    );
  });
});
