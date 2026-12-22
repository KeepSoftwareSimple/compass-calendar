import { render, screen } from "@testing-library/react";
import { BookingMeetingLinkField } from "@web/booking/BookingMeetingLinkField";
import { describe, expect, it } from "bun:test";

describe("BookingMeetingLinkField", () => {
  it("only renders an open link for http or https meeting URLs", () => {
    const { rerender } = render(
      <BookingMeetingLinkField
        bookingUrl="https://book.example.com/meet/ada"
        expandedShareActions
        onChange={() => {}}
        savedSlug="ada"
        slug="ada"
      />,
    );
    expect(
      screen.getByRole("link", { name: "Open meeting page" }),
    ).toHaveAttribute("href", "https://book.example.com/meet/ada");
    expect(
      screen.getByRole("link", { name: "Open meeting page" }),
    ).toHaveTextContent("Open meeting page");
    expect(
      screen.getByRole("button", { name: "Copy meeting link" }),
    ).toHaveTextContent("Copy meeting link");
    expect(
      screen.getByText(/try booking with yourself before sharing your link/),
    ).toBeInTheDocument();

    rerender(
      <BookingMeetingLinkField
        bookingUrl="javascript:alert(1)"
        expandedShareActions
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
        expandedShareActions
        onChange={() => {}}
        savedSlug="ada"
        slug="draft-slug"
      />,
    );
    expect(
      screen.queryByRole("link", { name: "Open meeting page" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/try booking with yourself before sharing your link/),
    ).not.toBeInTheDocument();

    rerender(
      <BookingMeetingLinkField
        bookingUrl="https://book.example.com/meet/ada"
        expandedShareActions
        onChange={() => {}}
        savedSlug="ada"
        showOpen={false}
        slug="ada"
      />,
    );
    expect(
      screen.queryByRole("link", { name: "Open meeting page" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/try booking with yourself before sharing your link/),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Copy meeting link" }),
    ).toBeInTheDocument();
  });

  it("keeps labeled actions without the standalone cue in compact settings", () => {
    render(
      <BookingMeetingLinkField
        bookingUrl="https://book.example.com/meet/ada"
        onChange={() => {}}
        savedSlug="ada"
        slug="ada"
      />,
    );
    expect(
      screen.getByRole("button", { name: "Copy meeting link" }),
    ).toHaveTextContent("Copy meeting link");
    expect(
      screen.getByRole("link", { name: "Open meeting page" }),
    ).toHaveAttribute("href", "https://book.example.com/meet/ada");
    expect(
      screen.queryByText(/try booking with yourself before sharing your link/),
    ).not.toBeInTheDocument();
  });
});
