import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { EventLinksField } from "@web/views/Forms/EventForm/EventLinksField";
import { describe, expect, it, mock } from "bun:test";

mock.module("@web/common/utils/clipboard/clipboard.util", () => ({
  copyText: mock(async () => true),
}));

const MEET = {
  url: "https://meet.google.com/abc-defg-hij",
  label: "Google Meet",
};

describe("EventLinksField", () => {
  it("shows each link as a link with a copy button", async () => {
    const user = userEvent.setup();
    render(
      <EventLinksField
        links={[MEET, { url: "https://www.example.com/agenda/", label: null }]}
        editable={false}
        onAddLink={() => {}}
        targetId="event-form-conference"
      />,
    );

    const meet = screen.getByRole("link", { name: "Google Meet" });
    expect(meet).toHaveAttribute("href", MEET.url);
    expect(meet).toHaveAttribute("id", "event-form-conference");
    expect(
      screen.getByRole("link", { name: "example.com/agenda" }),
    ).toHaveAttribute("href", "https://www.example.com/agenda/");
    expect(screen.getByTestId("l-icon")).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "copy Google Meet" }));
    expect(await screen.findByRole("button", { name: "Copied" })).toBeVisible();
  });

  it("adds a typed link on Enter, adding https:// when left off", async () => {
    const user = userEvent.setup();
    const onAddLink = mock((_url: string) => {});
    render(<EventLinksField links={[]} editable onAddLink={onAddLink} />);

    const input = screen.getByRole("textbox", { name: "Add link" });
    await user.type(input, "zoom.us/j/123{Enter}");

    expect(onAddLink).toHaveBeenCalledWith("https://zoom.us/j/123");
    expect(input).toHaveValue("");
  });

  it("keeps text that isn't a link and says why", async () => {
    const user = userEvent.setup();
    const onAddLink = mock((_url: string) => {});
    render(<EventLinksField links={[]} editable onAddLink={onAddLink} />);

    const input = screen.getByRole("textbox", { name: "Add link" });
    await user.type(input, "bring snacks{Enter}");

    expect(onAddLink).not.toHaveBeenCalled();
    expect(input).toHaveValue("bring snacks");
    expect(input).toHaveAttribute("aria-invalid", "true");
  });

  it("adds a pasted link when the field loses focus", async () => {
    const user = userEvent.setup();
    const onAddLink = mock((_url: string) => {});
    render(<EventLinksField links={[]} editable onAddLink={onAddLink} />);

    await user.click(screen.getByRole("textbox", { name: "Add link" }));
    await user.paste("https://example.com/doc");
    await user.tab();

    expect(onAddLink).toHaveBeenCalledWith("https://example.com/doc");
  });
});
