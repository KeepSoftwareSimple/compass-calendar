import { zoomOpenToEmail } from "@backend/zoom/zoom.service";
import { describe, expect, it } from "bun:test";

describe("zoomOpenToEmail", () => {
  it("hides Zoom when no hosts are listed", () => {
    expect(zoomOpenToEmail([], "host@example.com")).toBe(false);
  });

  it("opens Zoom to listed hosts, ignoring case", () => {
    expect(zoomOpenToEmail(["Host@Example.com"], "host@example.com")).toBe(
      true,
    );
    expect(zoomOpenToEmail(["host@example.com"], "other@example.com")).toBe(
      false,
    );
  });

  it("opens Zoom to every host with *", () => {
    expect(zoomOpenToEmail(["*"], "anyone@example.com")).toBe(true);
  });

  it("never matches a missing email", () => {
    expect(zoomOpenToEmail(["host@example.com"], undefined)).toBe(false);
  });
});
