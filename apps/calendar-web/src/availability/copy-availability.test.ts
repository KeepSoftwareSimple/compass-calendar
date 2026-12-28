import { BookingApi } from "@web/api/booking.api";
import {
  availabilityActions,
  setShareTimeZone,
  useAvailabilityStore,
} from "@web/availability/availability.store";
import {
  AVAILABILITY_COPIED_TOAST_ID,
  copyAvailability,
  startPickingAvailability,
} from "@web/availability/copy-availability";
import {
  registerToastPort,
  resetToastPort,
  type ToastApi,
} from "@web/common/utils/toast/toast.port";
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
      "If it's easier, you can book one of these times here: https://compasscalendar.com/meet/ada?once=abc&tz=America%2FChicago",
    );
    expect(useAvailabilityStore.getState().windows).toEqual([]);
  });

  it("writes the times and opens the link in the timezone picked for the guest", async () => {
    createLink.mockResolvedValue({
      url: "https://compasscalendar.com/meet/ada?once=abc",
    });
    setShareTimeZone("America/New_York");

    expect(await copyAvailability({ withLink: true })).toBe(true);

    const text = mockWriteText.mock.calls[0]?.[0] ?? "";
    expect(text).toContain("(EST)");
    expect(text).toContain("Mon, Jan 4: 11:00 AM to 12:30 PM");
    expect(text).toEndWith("?once=abc&tz=America%2FNew_York");
    // The next round starts back on the calendar's zone.
    availabilityActions.start();
    expect(useAvailabilityStore.getState().shareTimeZone).toBeNull();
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

describe("reopening after a copy", () => {
  const mockWriteText = mock((_text: string) => Promise.resolve());
  const activeToasts = new Set<string>();
  const toast = Object.assign(
    mock((_content: unknown, options?: { toastId?: string }) => {
      if (options?.toastId) activeToasts.add(options.toastId);
      return options?.toastId ?? "";
    }),
    {
      update: mock(() => {}),
      dismiss: mock((id?: string) => {
        if (id) activeToasts.delete(id);
      }),
      isActive: mock((id: string) => activeToasts.has(id)),
    },
  );

  beforeEach(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: mockWriteText },
    });
    activeToasts.clear();
    registerToastPort({ toast: toast as unknown as ToastApi });
    availabilityActions.stop();
    availabilityActions.start();
    availabilityActions.add(WINDOW);
  });

  afterEach(() => {
    resetToastPort();
    availabilityActions.stop();
  });

  it("brings back the copied times while the copied toast shows", async () => {
    expect(await copyAvailability()).toBe(true);
    expect(activeToasts.has(AVAILABILITY_COPIED_TOAST_ID)).toBe(true);

    startPickingAvailability("shortcut");

    const state = useAvailabilityStore.getState();
    expect(state.isPicking).toBe(true);
    expect(state.windows).toEqual([WINDOW]);
    expect(activeToasts.has(AVAILABILITY_COPIED_TOAST_ID)).toBe(false);
  });

  it("starts fresh once the copied toast is gone", async () => {
    expect(await copyAvailability()).toBe(true);
    toast.dismiss(AVAILABILITY_COPIED_TOAST_ID);

    startPickingAvailability("shortcut");

    expect(useAvailabilityStore.getState().windows).toEqual([]);
  });
});
