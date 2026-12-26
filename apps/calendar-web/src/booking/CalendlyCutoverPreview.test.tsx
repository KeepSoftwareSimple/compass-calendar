import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";
import { CalendlyCutoverPreview } from "@web/booking/CalendlyCutoverPreview";
import { expect, test } from "bun:test";

test("records a verified switch and manual rollback without changing either URL", () => {
  render(<CalendlyCutoverPreview />);
  const click = (name: string) =>
    fireEvent.click(screen.getByRole("button", { name }));
  click("Prepare checklist");
  expect(screen.getByRole("status")).toHaveTextContent(
    "Enter a Calendly booking link",
  );
  fireEvent.change(
    screen.getByRole("textbox", { name: "Calendly booking link" }),
    {
      target: { value: "https://calendly.com/solo/discovery" },
    },
  );
  fireEvent.change(
    screen.getByRole("textbox", { name: "Compass Meetings link" }),
    {
      target: { value: "https://compasscalendar.com/meet/solo?type=discovery" },
    },
  );
  click("Prepare checklist");
  expect(
    screen.queryByRole("button", { name: "I replaced this link" }),
  ).toBeNull();
  click("I checked the guest view");
  click("I replaced this link");
  expect(
    screen.getByText(/Link recorded for this placement:.*type=discovery/),
  ).toBeVisible();
  click("I restored the Calendly link");
  expect(
    screen.getByText(/Link recorded for this placement:.*calendly.com/),
  ).toBeVisible();
  expect(screen.getByRole("textbox", { name: "New Compass link" })).toHaveValue(
    "https://compasscalendar.com/meet/solo?type=discovery",
  );
});

test("prefills the live Compass link for a profile-level Calendly link", () => {
  render(
    <CalendlyCutoverPreview initialCompassUrl="https://www.compasscalendar.com/meet/solo" />,
  );
  expect(
    screen.getByRole("textbox", { name: "Compass Meetings link" }),
  ).toHaveValue("https://www.compasscalendar.com/meet/solo");
  fireEvent.change(
    screen.getByRole("textbox", { name: "Calendly booking link" }),
    { target: { value: "https://calendly.com/solo" } },
  );
  fireEvent.click(screen.getByRole("button", { name: "Prepare checklist" }));
  expect(
    screen.getByRole("link", { name: "Open new link to preview" }),
  ).toHaveAttribute("href", "https://www.compasscalendar.com/meet/solo");
  expect(
    screen.queryByRole("button", { name: "I replaced this link" }),
  ).toBeNull();
});
