import { BookingApi } from "@web/api/booking.api";
import {
  availabilityActions,
  useAvailabilityStore,
} from "@web/availability/availability.store";
import { copyAvailability } from "@web/availability/copy-availability";
import { setPinnedTimeZone } from "@web/timezone/effective-timezone.store";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from "bun:test";

const WINDOW = {
  start: "2027-01-04T16:00:00.000Z",
  end: "2027-01-04T17:30:00.000Z",
};

describe("copyAvailability", () => {
  const mockWriteText = mock((_text: string) => Promise.resolve());
  let createLink: ReturnType<typeof spyOn>;

  beforeEach(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: mockWriteText },
    });
    setPinnedTimeZone("America/Chicago");
    availabilityActions.start();
    availabilityActions.add(WINDOW);
    createLink = spyOn(BookingApi, "createOneTimeLink");
  });

  afterEach(() => {
    createLink.mockRestore();
    mockWriteText.mockClear();
  });

  it("ends the message with a link that offers only the picked times", async () => {
    createLink.mockResolvedValue({
      url: "https://compasscalendar.com/meet/ada?once=abc",
    });

    expect(await copyAvailability({ withLink: true })).toBe(true);

    expect(createLink).toHaveBeenCalledWith({ windows: [WINDOW] });
    expect(mockWriteText.mock.calls[0]?.[0]).toEndWith(
      "If it's easier, you can book one of these times here: https://compasscalendar.com/meet/ada?once=abc",
    );
    expect(useAvailabilityStore.getState().windows).toEqual([]);
  });

  it("makes one link when Copy is pressed twice", async () => {
    let resolveLink: (value: { url: string }) => void = () => {};
    createLink.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveLink = resolve;
        }),
    );

    const first = copyAvailability({ withLink: true });
    const second = copyAvailability({ withLink: true });
    expect(useAvailabilityStore.getState().isCopying).toBe(true);
    resolveLink({ url: "https://compasscalendar.com/meet/ada?once=abc" });

    expect(await first).toBe(true);
    expect(await second).toBe(true);
    expect(createLink).toHaveBeenCalledTimes(1);
    expect(mockWriteText).toHaveBeenCalledTimes(1);
    expect(useAvailabilityStore.getState().isCopying).toBe(false);
  });

  it("still copies the times when the link can't be made", async () => {
    createLink.mockRejectedValue(new Error("billing"));

    expect(await copyAvailability({ withLink: true })).toBe(true);

    expect(mockWriteText.mock.calls[0]?.[0]).not.toContain("you can book");
  });
});
