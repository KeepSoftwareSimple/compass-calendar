import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { DemoVideo } from "@web/components/DemoVideo/DemoVideo";
import { describe, expect, it } from "bun:test";

const Harness = () => {
  const [playing, setPlaying] = useState(false);
  return <DemoVideo playing={playing} onPlay={() => setPlaying(true)} />;
};

describe("DemoVideo", () => {
  it("loads nothing from YouTube until the viewer presses play", async () => {
    render(<Harness />);

    expect(screen.queryByTitle("Compass demo")).toBeNull();

    await userEvent.click(
      screen.getByRole("button", { name: /Watch Compass in action/ }),
    );

    expect(screen.getByTitle("Compass demo").getAttribute("src")).toContain(
      "youtube-nocookie.com/embed/",
    );
    expect(
      screen.queryByRole("button", { name: /Watch Compass in action/ }),
    ).toBeNull();
  });
});
