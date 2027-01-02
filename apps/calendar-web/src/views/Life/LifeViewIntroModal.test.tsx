import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PHONE_LAYOUT_QUERY } from "@web/common/hooks/usePhoneLayout";
import {
  LIFE_VIEW_INTRO_PRIMARY_LABEL,
  LIFE_VIEW_INTRO_TITLE,
} from "@web/views/Life/life-view-intro.util";
import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";

const dismiss = mock();

const { LifeViewIntroModal } =
  require("./LifeViewIntroModal") as typeof import("./LifeViewIntroModal");

const dialog = { name: LIFE_VIEW_INTRO_TITLE };

const introProps = {
  mounted: true,
  closing: false,
  dismiss,
};

describe("LifeViewIntroModal", () => {
  afterEach(() => {
    cleanup();
    dismiss.mockClear();
  });

  it("dismisses from the primary button", async () => {
    const user = userEvent.setup();
    render(<LifeViewIntroModal {...introProps} />);
    expect(screen.getByRole("dialog", dialog)).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: LIFE_VIEW_INTRO_PRIMARY_LABEL }),
    );
    expect(dismiss).toHaveBeenCalledWith("primary");
  });

  it("dismisses on Enter", async () => {
    const user = userEvent.setup();
    render(<LifeViewIntroModal {...introProps} />);
    await user.keyboard("{Enter}");
    expect(dismiss).toHaveBeenCalledWith("primary");
  });

  it("dismisses on Escape", async () => {
    const user = userEvent.setup();
    render(<LifeViewIntroModal {...introProps} />);
    await user.keyboard("{Escape}");
    expect(dismiss).toHaveBeenCalledWith("escape");
  });

  describe("without a birth date", () => {
    const onSubmit = mock();
    const onLeave = mock();
    const prompt = { today: new Date(2026, 0, 1), onSubmit, onLeave };

    afterEach(() => {
      onSubmit.mockClear();
      onLeave.mockClear();
    });

    it("saves a typed birth date on Enter", async () => {
      const user = userEvent.setup();
      render(<LifeViewIntroModal {...introProps} birthDatePrompt={prompt} />);
      const input = screen.getByRole("textbox", {
        name: "When were you born?",
      });
      expect(input).toHaveFocus();

      await user.keyboard("{Enter}");
      expect(screen.getByText("Enter your birth date")).toBeInTheDocument();
      expect(onSubmit).not.toHaveBeenCalled();

      await user.type(input, "Sep 14, 1993{Enter}");
      expect(onSubmit).toHaveBeenCalledWith(new Date(1993, 8, 14));
      expect(dismiss).toHaveBeenCalledWith("primary");
    });

    it("saves a random birth date from the keyboard", async () => {
      const user = userEvent.setup();
      render(<LifeViewIntroModal {...introProps} birthDatePrompt={prompt} />);
      await user.tab();
      await user.tab();
      expect(
        screen.getByRole("button", { name: "Use a random birth date" }),
      ).toHaveFocus();

      await user.keyboard("{Enter}");
      const [date] = onSubmit.mock.calls[0] as [Date];
      expect(date.getFullYear()).toBeGreaterThanOrEqual(1965);
      expect(date.getFullYear()).toBeLessThanOrEqual(2006);
      expect(dismiss).toHaveBeenCalledWith("primary");
    });

    it("leaves Life on Escape instead of showing an empty grid", async () => {
      const user = userEvent.setup();
      render(<LifeViewIntroModal {...introProps} birthDatePrompt={prompt} />);
      await user.keyboard("{Escape}");
      expect(onLeave).toHaveBeenCalled();
      expect(dismiss).not.toHaveBeenCalled();
    });
  });

  describe("on a touch screen", () => {
    const originalMatchMedia = window.matchMedia;
    const onSubmit = mock();
    const prompt = { today: new Date(2026, 0, 1), onSubmit, onLeave: mock() };

    beforeEach(() => {
      window.matchMedia = ((query: string) =>
        ({
          matches: query === PHONE_LAYOUT_QUERY,
          media: query,
          onchange: null,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
          addListener: () => undefined,
          removeListener: () => undefined,
          dispatchEvent: () => true,
        }) as MediaQueryList) as typeof window.matchMedia;
    });

    afterEach(() => {
      window.matchMedia = originalMatchMedia;
      onSubmit.mockClear();
    });

    it("asks for the birth date with a date picker and no Enter hint", async () => {
      const user = userEvent.setup();
      render(<LifeViewIntroModal {...introProps} birthDatePrompt={prompt} />);
      const input = screen.getByLabelText("When were you born?");
      expect(input).toHaveAttribute("type", "date");
      expect(input).toHaveAttribute("min", "1900-01-01");
      expect(input).toHaveAttribute("max", "2026-01-01");
      expect(screen.queryByText("Enter")).not.toBeInTheDocument();

      fireEvent.change(input, { target: { value: "1993-09-14" } });
      await user.click(screen.getByRole("button", { name: "Continue" }));
      expect(onSubmit).toHaveBeenCalledWith(new Date(1993, 8, 14));
    });

    it("hides the Enter hint on the intro button", () => {
      render(<LifeViewIntroModal {...introProps} />);
      expect(screen.queryByText("Enter")).not.toBeInTheDocument();
    });
  });
});
