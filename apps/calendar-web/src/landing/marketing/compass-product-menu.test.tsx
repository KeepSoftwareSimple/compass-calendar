import { fireEvent, render, screen } from "@testing-library/react";
import { CompassProductMenu } from "@web/landing/marketing/CompassProductMenu";
import { describe, expect, it } from "bun:test";

describe("CompassProductMenu", () => {
  it("opens on click and marks the current product", () => {
    render(<CompassProductMenu current="meet" />);

    const trigger = screen.getByRole("button", {
      name: "Compass, open products menu",
    });
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");

    expect(screen.getByRole("menu")).toBeVisible();
    expect(screen.getByRole("menuitem", { name: "Calendar" })).toHaveAttribute(
      "href",
      "/calendar",
    );
    expect(screen.getByRole("menuitem", { name: "Meet" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("menuitem", { name: "Compass" })).toHaveAttribute(
      "href",
      "/products",
    );
  });

  it("closes on Escape", () => {
    render(<CompassProductMenu current="calendar" />);

    const trigger = screen.getByRole("button", {
      name: "Compass, open products menu",
    });
    fireEvent.click(trigger);
    fireEvent.keyDown(document, { key: "Escape" });

    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("menu", { hidden: true })).not.toBeVisible();
  });

  it("closes when clicking outside", () => {
    render(
      <div>
        <CompassProductMenu current="calendar" />
        <button type="button">Outside</button>
      </div>,
    );

    const trigger = screen.getByRole("button", {
      name: "Compass, open products menu",
    });
    fireEvent.click(trigger);
    fireEvent.pointerDown(screen.getByRole("button", { name: "Outside" }));

    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });
});
