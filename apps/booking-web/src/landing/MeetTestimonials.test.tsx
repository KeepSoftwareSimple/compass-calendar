import { MeetTestimonials } from "@booking-web/landing/MeetTestimonials";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "bun:test";

describe("MeetTestimonials", () => {
  it("renders nothing while there are no real quotes", () => {
    const { container } = render(<MeetTestimonials testimonials={[]} />);
    expect(container.innerHTML).toBe("");
  });

  it("shows each quote with who said it", () => {
    render(
      <MeetTestimonials
        testimonials={[
          { quote: "Clients book me now.", name: "Sam", role: "Tutor" },
        ]}
      />,
    );
    expect(
      screen.getByRole("heading", { name: "What hosts say" }),
    ).toBeTruthy();
    expect(screen.getByText("Clients book me now.")).toBeTruthy();
    expect(screen.getByText("Sam, Tutor")).toBeTruthy();
  });
});
