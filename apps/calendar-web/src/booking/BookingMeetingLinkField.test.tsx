import { render, screen } from "@testing-library/react";
import { BookingMeetingLinkField } from "@web/booking/BookingMeetingLinkField";
import { describe, expect, it } from "bun:test";

describe("BookingMeetingLinkField", () => {
  it("only renders an open link for http or https meeting URLs", () => {
    const { rerender } = render(
      <BookingMeetingLinkField
        bookingUrl="https://book.example.com/meet/ada"
        onChange={() => {}}
        savedSlug="ada"
        slug="ada"
      />,
    );
    expect(
      screen.getByRole("link", { name: "Open meeting page" }),
    ).toHaveAttribute("href", "https://book.example.com/meet/ada");

    rerender(
      <BookingMeetingLinkField
        bookingUrl="javascript:alert(1)"
        onChange={() => {}}
        savedSlug="ada"
        slug="ada"
      />,
    );
    expect(
      screen.queryByRole("link", { name: "Open meeting page" }),
    ).not.toBeInTheDocument();

    rerender(
      <BookingMeetingLinkField
        bookingUrl="https://book.example.com/meet/ada"
        onChange={() => {}}
        savedSlug="ada"
        slug="draft-slug"
      />,
    );
    expect(
      screen.queryByRole("link", { name: "Open meeting page" }),
    ).not.toBeInTheDocument();
  });
});
