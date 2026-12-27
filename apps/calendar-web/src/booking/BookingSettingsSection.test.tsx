import "@testing-library/jest-dom";
import { HotkeysProvider, resolveModifier } from "@tanstack/react-hotkeys";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import {
  buildDefaultAdminPutInput,
  DEFAULT_WEEKLY_AVAILABILITY,
  type WeeklyAvailability,
} from "@core/types/booking.contracts";
import { getCalendarCapabilities } from "@core/types/calendar.contracts";
import {
  CalendarIdSchema,
  TimeZoneSchema,
} from "@core/types/domain-primitives";
import { server } from "@web/__tests__/__mocks__/server/mock.server";
import { createTestToastPort } from "@web/__tests__/helpers/web-test-seams";
import { createStoreWrapper } from "@web/__tests__/render-with-store";
import {
  createMockCalendar,
  createMockConnection,
} from "@web/__tests__/utils/factories/calendar.factory";
import { UserContext } from "@web/auth/compass/user/context/UserContext";
import {
  CONNECT_CALENDAR_LABEL,
  RECONNECT_CALENDAR_LABEL,
} from "@web/auth/providers/provider-copy.util";
import {
  resetProviderAvailabilityForTests,
  setProviderAvailabilityForTests,
} from "@web/auth/providers/useIsProviderAvailable";
import { userMetadataActions } from "@web/auth/state/user-metadata.store";
import { BOOKING_CONNECT_EMPTY_ENV_COPY } from "@web/booking/BookingConnectPrompt";
import { BOOKING_MORE_OPTIONS_LABEL } from "@web/booking/BookingMoreOptions";
import { BOOKING_SAVE_CHANGES_LABEL } from "@web/booking/BookingSaveBar";
import { BookingSettingsSection } from "@web/booking/BookingSettingsSection";
import { BOOKING_SAVE_ERROR_COPY } from "@web/booking/booking.query";
import { BOOKING_ADDRESS_CHANGE_WARNING } from "@web/booking/booking-address.util";
import { BOOKING_APPLE_DESTINATION_HINT } from "@web/booking/booking-conference.copy";
import {
  bookingFieldAttrs,
  focusBookingField,
} from "@web/booking/booking-sequence.fields";
import {
  clearGuestMeetingSetupDraft,
  readGuestMeetingSetupDraft,
  writeGuestMeetingSetupDraft,
} from "@web/booking/guest-meeting-setup.util";
import { calendarQueryKeys } from "@web/calendars/calendar.query";
import { ENV_WEB } from "@web/common/constants/env.constants";
import { createObjectIdString } from "@web/common/utils/id/object-id.util";
import {
  registerToastPort,
  resetToastPort,
} from "@web/common/utils/toast/toast.port";
import { LogoutConfirmationContext } from "@web/components/LogoutConfirmation/hooks/useLogoutConfirmation";
import { settingsActions } from "@web/settings/settings.store";
import { useSettingsShortcuts } from "@web/settings/useSettingsShortcuts";
import { clearAppLockReasons } from "@web/shortcuts/app-lock";
import { setPinnedTimeZone } from "@web/timezone/effective-timezone.store";
import {
  afterAll,
  afterEach,
  describe,
  expect,
  it,
  mock,
  setSystemTime,
} from "bun:test";

const actualAppAccessModule = await import("@web/billing/useAppAccess");
const actualUseAppAccess = actualAppAccessModule.useAppAccess;
const actualUseIsAppAccessPending = actualAppAccessModule.useIsAppAccessPending;
let isAppAccessMocked = true;
let mockedAppAccess: ReturnType<typeof actualUseAppAccess> = { kind: "open" };
mock.module("@web/billing/useAppAccess", () => ({
  useAppAccess: (...args: Parameters<typeof actualUseAppAccess>) =>
    isAppAccessMocked ? mockedAppAccess : actualUseAppAccess(...args),
  useIsAppAccessPending: () =>
    isAppAccessMocked ? false : actualUseIsAppAccessPending(),
}));

const mockTrack = mock();
const actualTrack = { ...(await import("@web/auth/posthog/track")) };
let isTrackMocked = true;
mock.module("@web/auth/posthog/track", () => ({
  ...actualTrack,
  track: (...args: Parameters<typeof actualTrack.track>) =>
    isTrackMocked ? mockTrack(...args) : actualTrack.track(...args),
}));

// Booking settings is a signed-in surface. The chooser starts sign-up when
// SessionContext is unsigned, so tests that only mark connect availability
// would hide the Connect Google Calendar button.
const actualUseSession = (await import("@web/auth/compass/session/useSession"))
  .useSession;
let isSessionMocked = true;
mock.module("@web/auth/compass/session/useSession", () => ({
  useSession: (...args: Parameters<typeof actualUseSession>) =>
    isSessionMocked
      ? { authenticated: true, setAuthenticated: mock() }
      : actualUseSession(...args),
}));

afterAll(() => {
  isAppAccessMocked = false;
  isTrackMocked = false;
  isSessionMocked = false;
});

afterEach(() => {
  mockedAppAccess = { kind: "open" };
  isAppAccessMocked = true;
  mockTrack.mockClear();
  setSystemTime();
  setPinnedTimeZone(null);
  clearAppLockReasons();
  setClipboard(originalClipboard);
  resetToastPort();
  resetProviderAvailabilityForTests();
});

const writableCalendar = createMockCalendar({
  id: CalendarIdSchema.parse(createObjectIdString()),
  name: "Work",
  accountEmail: "host@example.com",
});

const bookingPageUrl = `${ENV_WEB.API_BASEURL}/booking/page`;

const HOST_TIME_ZONE = "America/Chicago";

const originalClipboard = navigator.clipboard;
const setClipboard = (value: unknown) => {
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value,
    writable: true,
  });
};

const unconfiguredPage = () => ({
  enabled: false,
  durationMinutes: 30,
  destinationCalendarId: writableCalendar.id,
  blockingCalendarIds: [writableCalendar.id],
  timeZone: "UTC",
  weeklyAvailability: DEFAULT_WEEKLY_AVAILABILITY,
  minNoticeHours: 4,
  maxHorizonDays: 60,
  isConfigured: false,
  suggestedSlug: "hostuser",
});

const savedOffPage = () => ({
  enabled: false,
  durationMinutes: 30,
  destinationCalendarId: writableCalendar.id,
  blockingCalendarIds: [writableCalendar.id],
  timeZone: "UTC",
  weeklyAvailability: DEFAULT_WEEKLY_AVAILABILITY,
  minNoticeHours: 4,
  maxHorizonDays: 60,
  id: createObjectIdString(),
  slug: "hostuser",
  hostUserId: createObjectIdString(),
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  bookingUrl: "https://compasscalendar.com/meet/hostuser",
});

const putSavedPage = (body: Record<string, unknown>) => {
  const slug = typeof body.slug === "string" ? body.slug : "hostuser";
  return {
    ...savedOffPage(),
    enabled: body.enabled === true,
    durationMinutes: body.durationMinutes ?? 30,
    destinationCalendarId: body.destinationCalendarId ?? writableCalendar.id,
    blockingCalendarIds: body.blockingCalendarIds ?? [writableCalendar.id],
    timeZone: body.timeZone ?? "UTC",
    weeklyAvailability: body.weeklyAvailability ?? DEFAULT_WEEKLY_AVAILABILITY,
    minNoticeHours: body.minNoticeHours ?? 4,
    maxHorizonDays: body.maxHorizonDays ?? 60,
    slug,
    bookingUrl: `https://compasscalendar.com/meet/${slug}`,
  };
};

const healthyGoogleMetadata = {
  connections: [createMockConnection("host@example.com")],
};

function BookingSettingsWithShortcuts() {
  useSettingsShortcuts({
    enabled: true,
    hasBilling: false,
    hasBooking: true,
    page: "booking",
  });
  return <BookingSettingsSection />;
}

function findStickyAncestor(element: HTMLElement): HTMLElement | null {
  let current: HTMLElement | null = element;
  while (current) {
    const className = current.getAttribute("class") ?? "";
    if (className.split(/\s+/).includes("sticky")) {
      return current;
    }
    current = current.parentElement;
  }
  return null;
}

describe("BookingSettingsSection", () => {
  it("offers explicit sign-in recovery and preserves a guest draft", async () => {
    const { wrapper } = createStoreWrapper();
    const draft = {
      ...buildDefaultAdminPutInput(TimeZoneSchema.parse("UTC")),
      slug: "saved-guest-draft",
    };
    writeGuestMeetingSetupDraft(draft);
    const openLogoutConfirmation = mock();
    try {
      render(
        <UserContext.Provider value={{ profileNotFound: true }}>
          <LogoutConfirmationContext.Provider
            value={{
              isOpen: false,
              closeLogoutConfirmation: mock(),
              openLogoutConfirmation,
            }}
          >
            <BookingSettingsSection />
          </LogoutConfirmationContext.Provider>
        </UserContext.Provider>,
        { wrapper },
      );

      expect(screen.getByRole("alert")).toHaveTextContent(
        "Your sign-in didn't finish.",
      );
      expect(openLogoutConfirmation).not.toHaveBeenCalled();
      await userEvent.click(
        screen.getByRole("button", { name: "Log out to retry" }),
      );
      expect(openLogoutConfirmation).toHaveBeenCalledTimes(1);
      expect(readGuestMeetingSetupDraft()?.slug).toBe(draft.slug);
    } finally {
      clearGuestMeetingSetupDraft();
    }
  });

  it("shows a connect prompt when no healthy connection exists", async () => {
    setProviderAvailabilityForTests("google", "available", "connect");
    userMetadataActions.set({
      connections: [],
    });
    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(unconfiguredPage())),
    );

    const { wrapper } = createStoreWrapper();
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    expect(
      await screen.findByText(
        /Connect a Google account to enable your meeting page/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: CONNECT_CALENDAR_LABEL.google }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("switch", { name: "Meeting page" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Duration")).not.toBeInTheDocument();
  });

  it("waits for initial metadata and calendar discovery instead of asking for another connection", async () => {
    userMetadataActions.clear();
    userMetadataActions.setLoading();
    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(unconfiguredPage())),
    );
    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, []);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    expect(
      await screen.findByText("Getting your calendars ready…"),
    ).toBeInTheDocument();
    act(() => {
      userMetadataActions.set({
        connections: [
          createMockConnection("host@example.com", {
            connectionState: "IMPORTING",
            state: "importing",
          }),
        ],
      });
    });
    expect(
      screen.getByText("Getting your calendars ready…"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: CONNECT_CALENDAR_LABEL.google }),
    ).not.toBeInTheDocument();

    act(() => userMetadataActions.set(healthyGoogleMetadata));
    expect(
      screen.getByText("Getting your calendars ready…"),
    ).toBeInTheDocument();
    act(() => {
      queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    });

    expect(
      await screen.findByRole("heading", { name: "Pick your address" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Page address")).toHaveValue("hostuser");
  });

  it("shows provider-neutral empty-env copy when no connect provider is configured", async () => {
    setProviderAvailabilityForTests("google", "unavailable", "connect");
    setProviderAvailabilityForTests("microsoft", "unavailable", "connect");
    setProviderAvailabilityForTests("apple", "unavailable", "connect");
    userMetadataActions.set({
      connections: [],
    });
    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(unconfiguredPage())),
    );

    const { wrapper } = createStoreWrapper();
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    expect(
      await screen.findByText(BOOKING_CONNECT_EMPTY_ENV_COPY),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("keeps the form and shows a reconnect banner when Google needs reconnecting", async () => {
    setProviderAvailabilityForTests("google", "available", "connect");
    userMetadataActions.set({
      connections: [
        createMockConnection("host@example.com", {
          connectionState: "RECONNECT_REQUIRED",
          state: "actionRequired",
        }),
      ],
    });
    const bookingUrl = "https://compasscalendar.com/meet/hostuser";
    server.use(
      http.get(bookingPageUrl, () =>
        HttpResponse.json({
          ...savedOffPage(),
          enabled: true,
          bookingUrl,
        }),
      ),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    expect(
      await screen.findByRole("switch", { name: "Meeting page" }),
    ).toHaveAttribute("aria-checked", "true");
    expect(screen.getByLabelText("Meeting link")).toHaveValue(bookingUrl);
    expect(screen.getByText(/needs reconnecting/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: RECONNECT_CALENDAR_LABEL.google }),
    ).toBeInTheDocument();
    expect(mockTrack).toHaveBeenCalledWith("booking_settings_opened", {
      has_connection: false,
      is_live: false,
      is_bookable: false,
      configured_host: true,
    });
  });

  it("keeps the form and shows an importing banner with no reconnect button", async () => {
    userMetadataActions.set({
      connections: [
        createMockConnection("host@example.com", {
          connectionState: "IMPORTING",
          state: "importing",
        }),
      ],
    });
    server.use(
      http.get(bookingPageUrl, () =>
        HttpResponse.json({
          ...savedOffPage(),
          enabled: true,
          bookingUrl: "https://compasscalendar.com/meet/hostuser",
        }),
      ),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    expect(
      await screen.findByRole("switch", { name: "Meeting page" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/still importing/)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: RECONNECT_CALENDAR_LABEL.google }),
    ).not.toBeInTheDocument();
  });

  it("shows booking settings when a healthy non-google connection exists", async () => {
    userMetadataActions.set({
      connections: [
        createMockConnection("user@outlook.com", { provider: "microsoft" }),
      ],
    });

    server.use(
      http.get(bookingPageUrl, () =>
        HttpResponse.json({
          ...savedOffPage(),
          destinationCalendarId: writableCalendar.id,
          blockingCalendarIds: [writableCalendar.id],
        }),
      ),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [
      createMockCalendar({
        id: writableCalendar.id,
        name: writableCalendar.name,
        provider: "microsoft",
        accountEmail: "user@outlook.com",
      }),
    ]);

    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    expect(await screen.findByLabelText("Duration")).toBeInTheDocument();
    expect(
      screen.queryByText(
        /Connect a Google account to enable your meeting page/,
      ),
    ).not.toBeInTheDocument();
  });

  it("saves 30-minute duration and shows the copyable booking link", async () => {
    const user = userEvent.setup({ delay: null });
    const slug = "hostuser";
    const bookingUrl = `https://compasscalendar.com/meet/${slug}`;
    let savedBody: unknown;

    userMetadataActions.set(healthyGoogleMetadata);

    server.use(
      http.get(bookingPageUrl, () =>
        HttpResponse.json({
          ...savedOffPage(),
          durationMinutes: 45,
          timeZone: "America/New_York",
        }),
      ),
      http.put(bookingPageUrl, async ({ request }) => {
        savedBody = await request.json();
        return HttpResponse.json({
          ...(savedBody as object),
          id: createObjectIdString(),
          slug,
          hostUserId: createObjectIdString(),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          bookingUrl,
        });
      }),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);

    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    const save = await screen.findByRole("button", {
      name: BOOKING_SAVE_CHANGES_LABEL,
    });
    const stickyBar = findStickyAncestor(save);
    expect(stickyBar).not.toBeNull();

    await user.selectOptions(screen.getByLabelText("Duration"), "30");
    await user.click(screen.getByRole("switch", { name: "Meeting page" }));

    await waitFor(() => {
      expect(savedBody).toMatchObject({
        durationMinutes: 30,
        enabled: true,
      });
    });

    expect(await screen.findByLabelText("Meeting link")).toHaveValue(
      bookingUrl,
    );
    const openLink = screen.getByRole("link", { name: "Open meeting page" });
    expect(openLink).toHaveAttribute("href", bookingUrl);
    expect(openLink).toHaveAttribute("target", "_blank");
  });

  it("saves again after the first save, sending only PUT input keys", async () => {
    const user = userEvent.setup({ delay: null });
    const slug = "hostuser";
    const bookingUrl = `https://compasscalendar.com/meet/${slug}`;
    const savedBodies: Record<string, unknown>[] = [];

    userMetadataActions.set(healthyGoogleMetadata);

    // The saved-page shape, which is what GET really returns once a slug
    // exists. Seeding the form from this used to poison every later save:
    // the response-only keys rode along into the strict PUT schema.
    const savedPage = {
      id: createObjectIdString(),
      slug,
      hostUserId: createObjectIdString(),
      enabled: false,
      durationMinutes: 45,
      destinationCalendarId: writableCalendar.id,
      blockingCalendarIds: [writableCalendar.id],
      timeZone: "America/New_York",
      weeklyAvailability: DEFAULT_WEEKLY_AVAILABILITY,
      minNoticeHours: 4,
      maxHorizonDays: 60,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      bookingUrl,
    };

    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(savedPage)),
      http.put(bookingPageUrl, async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>;
        savedBodies.push(body);
        return HttpResponse.json({ ...savedPage, ...body });
      }),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);

    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await screen.findByRole("switch", { name: "Meeting page" });

    await user.selectOptions(screen.getByLabelText("Duration"), "30");
    await user.click(
      screen.getByRole("button", { name: BOOKING_SAVE_CHANGES_LABEL }),
    );
    await waitFor(() => {
      expect(savedBodies).toHaveLength(1);
    });

    await user.selectOptions(screen.getByLabelText("Duration"), "15");
    await user.click(await screen.findByText(BOOKING_MORE_OPTIONS_LABEL));
    await user.selectOptions(
      screen.getByLabelText("Buffer between meetings"),
      "10 min",
    );
    await user.selectOptions(
      screen.getByLabelText("Max meetings per day"),
      "4 meetings",
    );
    await user.type(screen.getByLabelText("Location"), "12 Main St");
    await user.type(
      screen.getByLabelText("Question for guests"),
      "What should we cover?",
    );
    await user.type(
      screen.getByLabelText("After booking, send guests to"),
      "https://forms.example.com/intake",
    );
    await user.click(
      screen.getByRole("checkbox", { name: /Send guests a thank-you email/ }),
    );
    await user.click(
      screen.getByRole("button", { name: BOOKING_SAVE_CHANGES_LABEL }),
    );

    await waitFor(() => {
      expect(savedBodies).toHaveLength(2);
    });
    expect(savedBodies[1]).toMatchObject({
      durationMinutes: 15,
      meetingBufferMinutes: 10,
      dailyBookingLimit: 4,
      guestQuestion: "What should we cover?",
      meetingLocation: "12 Main St",
      afterBookingUrl: "https://forms.example.com/intake",
      guestEmails: true,
    });
    expect(Object.keys(savedBodies[1] ?? {}).sort()).toEqual([
      "afterBookingUrl",
      "blockingCalendarIds",
      "dailyBookingLimit",
      "destinationCalendarId",
      "durationMinutes",
      "enabled",
      "guestEmails",
      "guestQuestion",
      "maxHorizonDays",
      "meetingBufferMinutes",
      "meetingLocation",
      "minNoticeHours",
      "slug",
      "timeOff",
      "timeZone",
      "weeklyAvailability",
    ]);
  });

  it("blocks a save when the after-booking link is not an https URL", async () => {
    const user = userEvent.setup({ delay: null });
    const savedBodies: unknown[] = [];
    userMetadataActions.set(healthyGoogleMetadata);
    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(savedOffPage())),
      http.put(bookingPageUrl, async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>;
        savedBodies.push(body);
        return HttpResponse.json(putSavedPage(body));
      }),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await screen.findByRole("switch", { name: "Meeting page" });
    await user.click(await screen.findByText(BOOKING_MORE_OPTIONS_LABEL));
    await user.type(
      screen.getByLabelText("After booking, send guests to"),
      "forms.example.com/intake",
    );
    await user.click(
      screen.getByRole("button", { name: BOOKING_SAVE_CHANGES_LABEL }),
    );

    expect(
      await screen.findByText("Use a full link that starts with https://"),
    ).toBeInTheDocument();
    expect(savedBodies).toHaveLength(0);
  });

  it("shows destination, blocking calendars, notice, horizon, buffer, and daily limit in More options", async () => {
    userMetadataActions.set(healthyGoogleMetadata);

    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(savedOffPage())),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);

    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    const summary = await screen.findByText(BOOKING_MORE_OPTIONS_LABEL);
    await userEvent.setup({ delay: null }).click(summary);

    expect(screen.queryByLabelText("Page address")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Destination calendar")).toBeInTheDocument();
    expect(screen.getByText("Blocking calendars")).toBeInTheDocument();
    expect(screen.getByLabelText("Minimum notice (hours)")).toBeInTheDocument();
    expect(screen.getByLabelText("Maximum horizon (days)")).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: "Buffer between meetings" }),
    ).toHaveDisplayValue("None");
    expect(
      screen.getByRole("combobox", { name: "Max meetings per day" }),
    ).toHaveDisplayValue("No limit");
    expect(screen.queryByLabelText("Welcome text")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("checkbox", { name: "Guest can invite others" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Pending, maybe, and declined/),
    ).not.toBeInTheDocument();
  });

  it("shows the slug rule only as an error, not as standing helper copy", async () => {
    const user = userEvent.setup({ delay: null });
    userMetadataActions.set(healthyGoogleMetadata);

    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(savedOffPage())),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    const address = await screen.findByLabelText("Meeting link");
    await user.clear(address);
    await user.type(address, `${window.location.origin}/meet/ab`);
    await user.tab();

    expect(
      screen.getByText("Use 3 to 32 lowercase letters, digits, or hyphens"),
    ).toHaveAttribute("role", "alert");
  });

  it("copies a fresh one-time link for a saved page", async () => {
    const user = userEvent.setup({ delay: null });
    const writeText = mock(() => Promise.resolve());
    setClipboard({ writeText });
    const onceUrl = "https://compasscalendar.com/meet/hostuser?once=abc123";
    userMetadataActions.set(healthyGoogleMetadata);
    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(savedOffPage())),
      http.post(`${bookingPageUrl}/one-time-links`, () =>
        HttpResponse.json({ url: onceUrl }),
      ),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await user.click(
      await screen.findByRole("button", { name: "Copy one-time link" }),
    );

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(onceUrl);
    });
  });

  it("copies a booking message only for a checked, live page and tracks successful copies", async () => {
    const user = userEvent.setup({ delay: null });
    const { port, mocks } = createTestToastPort();
    registerToastPort(port);
    const writeText = mock(() => Promise.resolve());
    setClipboard({ writeText });
    userMetadataActions.set(healthyGoogleMetadata);
    const livePage = { ...savedOffPage(), enabled: true };
    server.use(http.get(bookingPageUrl, () => HttpResponse.json(livePage)));

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await user.click(
      await screen.findByRole("button", { name: "Copy booking message" }),
    );
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(
        `Here's my booking link if you'd like to pick a time that works for you: ${livePage.bookingUrl}`,
      );
      expect(mockTrack).toHaveBeenCalledWith("booking_link_copied", {
        source: "message",
      });
      expect(mocks.toast).toHaveBeenCalledWith(
        "Booking message copied. Paste it into an email or text.",
        expect.any(Object),
      );
    });

    mockTrack.mockClear();
    writeText.mockImplementation(() => Promise.reject(new Error("denied")));
    await user.click(
      screen.getByRole("button", { name: "Copy booking message" }),
    );
    await waitFor(() => {
      expect(mocks.toast).toHaveBeenCalledWith(
        "Could not copy the message. Copy the meeting link instead.",
        expect.any(Object),
      );
    });
    expect(mockTrack).not.toHaveBeenCalledWith("booking_link_copied", {
      source: "message",
    });
  });

  it("copies a website button for a live page", async () => {
    const user = userEvent.setup({ delay: null });
    const writeText = mock(() => Promise.resolve());
    setClipboard({ writeText });
    userMetadataActions.set(healthyGoogleMetadata);
    const livePage = { ...savedOffPage(), enabled: true };
    server.use(http.get(bookingPageUrl, () => HttpResponse.json(livePage)));

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await user.click(
      await screen.findByRole("button", { name: "Add to your website" }),
    );
    await user.click(
      screen.getByRole("button", { name: "Copy website button" }),
    );

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(
        expect.stringContaining(`href="${livePage.bookingUrl}"`),
      );
    });
  });

  it("copies an inline embed for a live page", async () => {
    const user = userEvent.setup({ delay: null });
    const writeText = mock(() => Promise.resolve());
    setClipboard({ writeText });
    userMetadataActions.set(healthyGoogleMetadata);
    const livePage = { ...savedOffPage(), enabled: true };
    server.use(http.get(bookingPageUrl, () => HttpResponse.json(livePage)));

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await user.click(
      await screen.findByRole("button", { name: "Add to your website" }),
    );
    await user.click(screen.getByRole("button", { name: "Copy inline embed" }));

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(
        expect.stringContaining(`<iframe src="${livePage.bookingUrl}"`),
      );
    });
  });

  it("does not offer a website button while the page is off", async () => {
    userMetadataActions.set(healthyGoogleMetadata);
    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(savedOffPage())),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    expect(await screen.findByLabelText("Meeting link")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Copy website button" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Copy inline embed" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Add to your website" }),
    ).not.toBeInTheDocument();
  });

  it("renders a live page with the Meeting link field and no Live at line", async () => {
    userMetadataActions.set(healthyGoogleMetadata);

    server.use(
      http.get(bookingPageUrl, () =>
        HttpResponse.json({ ...savedOffPage(), enabled: true }),
      ),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    expect(await screen.findByLabelText("Meeting link")).toBeInTheDocument();
    expect(screen.queryByText("Live at")).not.toBeInTheDocument();
  });

  it("seeds the booking timezone from the user's zone when never configured", async () => {
    userMetadataActions.set(healthyGoogleMetadata);
    // Pinned rather than relying on the browser zone: CI runs at TZ=UTC, where
    // a browser-zone assertion would pass even against the "UTC" placeholder.
    setPinnedTimeZone(HOST_TIME_ZONE);
    // The copy renders the zone's current abbreviation, so the clock has to be
    // pinned too: on an unpinned clock this asserted CDT and started failing
    // the moment Chicago fell back to CST on 2026-11-01.
    setSystemTime(new Date("2026-10-15T12:00:00.000Z"));

    server.use(
      http.get(bookingPageUrl, () =>
        HttpResponse.json({
          enabled: false,
          durationMinutes: 30,
          destinationCalendarId: writableCalendar.id,
          blockingCalendarIds: [writableCalendar.id],
          // Fallback when the host has no calendar timezone yet. Settings
          // still seeds the calendar-view zone for an unconfigured page.
          timeZone: "UTC",
          weeklyAvailability: [],
          minNoticeHours: 4,
          maxHorizonDays: 60,
          isConfigured: false,
          suggestedSlug: "hostuser",
        }),
      ),
      http.put(bookingPageUrl, async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json(putSavedPage(body));
      }),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);

    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await userEvent.setup({ delay: null }).click(
      await screen.findByRole("button", {
        name: /^(Use this address|Continue)/,
      }),
    );

    expect(await screen.findByText("Step 2 of 4")).toBeInTheDocument();
    expect(
      screen.getByText(
        /Times are in Chicago \(CDT\)\. You can change this later\./,
      ),
    ).toBeInTheDocument();
  });

  it("keeps a configured page's stored timezone even when it is UTC", async () => {
    userMetadataActions.set(healthyGoogleMetadata);
    setPinnedTimeZone(HOST_TIME_ZONE);

    server.use(
      http.get(bookingPageUrl, () =>
        HttpResponse.json({
          enabled: false,
          durationMinutes: 30,
          destinationCalendarId: writableCalendar.id,
          blockingCalendarIds: [writableCalendar.id],
          timeZone: "UTC",
          weeklyAvailability: [],
          minNoticeHours: 4,
          maxHorizonDays: 60,
          // Saved, never enabled. UTC here is a deliberate choice.
          isConfigured: true,
          suggestedSlug: "hostuser",
        }),
      ),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);

    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await userEvent
      .setup({ delay: null })
      .click(await screen.findByText(BOOKING_MORE_OPTIONS_LABEL));
    const trigger = screen.getByRole("button", {
      name: /^Meeting timezone:/,
    });
    expect(trigger).toHaveAccessibleName("Meeting timezone: UTC (UTC)");
  });

  it("keeps the timezone trigger in More options", async () => {
    const user = userEvent.setup({ delay: null });
    userMetadataActions.set(healthyGoogleMetadata);
    server.use(
      http.get(bookingPageUrl, () =>
        HttpResponse.json({
          ...savedOffPage(),
          timeZone: "America/Denver",
        }),
      ),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await screen.findByRole("combobox", {
      name: "Monday start",
    });
    expect(screen.queryByText(/Times in/)).not.toBeInTheDocument();

    const meetingLink = await screen.findByLabelText("Meeting link");
    await user.click(screen.getByText(BOOKING_MORE_OPTIONS_LABEL));
    const destination = screen.getByRole("combobox", {
      name: "Destination calendar",
    });
    const trigger = screen.getByRole("button", {
      name: /^Meeting timezone:/,
    });
    expect(
      meetingLink.compareDocumentPosition(destination) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(
      destination.compareDocumentPosition(trigger) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("opens More options and focuses the timezone trigger on a TIMEZONE_REQUIRED save error", async () => {
    const user = userEvent.setup({ delay: null });
    const { port, mocks } = createTestToastPort();
    registerToastPort(port);
    userMetadataActions.set(healthyGoogleMetadata);
    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(savedOffPage())),
      http.put(bookingPageUrl, () =>
        HttpResponse.json(
          {
            code: "TIMEZONE_REQUIRED",
            message: "Timezone is required",
          },
          { status: 400 },
        ),
      ),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await user.click(
      await screen.findByRole("switch", { name: "Meeting page" }),
    );

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        BOOKING_SAVE_ERROR_COPY.TIMEZONE_REQUIRED,
      );
    });
    expect(mocks.error).not.toHaveBeenCalled();
    const trigger = screen.getByRole("button", {
      name: /^Meeting timezone:/,
    });
    expect(trigger.closest("details")).toHaveAttribute("open");
    await waitFor(() => {
      expect(document.activeElement).toBe(trigger);
    });
  });

  it("shows step 1 of 4 on an unconfigured page with Continue focused", async () => {
    userMetadataActions.set(healthyGoogleMetadata);

    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(unconfiguredPage())),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    expect(await screen.findByText("Step 1 of 4")).toBeInTheDocument();
    expect(
      await screen.findByRole("heading", { name: "Pick your address" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Page address")).toHaveValue("hostuser");
    expect(
      screen.getByText(`Your link: ${window.location.origin}/meet/hostuser`),
    ).toBeInTheDocument();
    const continueButton = screen.getByRole("button", {
      name: /^Use this address/,
    });
    expect(continueButton).toBeInTheDocument();
    await waitFor(() => {
      expect(continueButton).toHaveFocus();
    });
    expect(screen.queryByLabelText("Duration")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("switch", { name: "Meeting page" }),
    ).not.toBeInTheDocument();
  });

  it("Enter on the address input saves a draft and shows step 2 of 4", async () => {
    const user = userEvent.setup({ delay: null });
    let savedBody: unknown;
    userMetadataActions.set(healthyGoogleMetadata);

    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(unconfiguredPage())),
      http.put(bookingPageUrl, async ({ request }) => {
        savedBody = await request.json();
        return HttpResponse.json(
          putSavedPage(savedBody as Record<string, unknown>),
        );
      }),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await screen.findByText("Step 1 of 4");
    const address = screen.getByLabelText("Page address");
    await user.clear(address);
    await user.type(address, "my-slug");
    await user.keyboard("{Enter}");

    await waitFor(() => {
      expect(savedBody).toMatchObject({
        enabled: false,
        slug: "my-slug",
      });
    });
    expect(await screen.findByText("Step 2 of 4")).toBeInTheDocument();
  });

  it("Use this address saves the suggested slug without typing", async () => {
    const user = userEvent.setup({ delay: null });
    let savedBody: unknown;
    userMetadataActions.set(healthyGoogleMetadata);

    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(unconfiguredPage())),
      http.put(bookingPageUrl, async ({ request }) => {
        savedBody = await request.json();
        return HttpResponse.json(
          putSavedPage(savedBody as Record<string, unknown>),
        );
      }),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await screen.findByText("Step 1 of 4");
    await user.click(screen.getByRole("button", { name: /^Use this address/ }));

    await waitFor(() => {
      expect(savedBody).toMatchObject({
        enabled: false,
        slug: "hostuser",
      });
    });
    expect(await screen.findByText("Step 2 of 4")).toBeInTheDocument();
  });

  it("Continue saves a disabled draft with the typed slug and shows step 2 of 4", async () => {
    const user = userEvent.setup({ delay: null });
    let savedBody: unknown;
    userMetadataActions.set(healthyGoogleMetadata);

    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(unconfiguredPage())),
      http.put(bookingPageUrl, async ({ request }) => {
        savedBody = await request.json();
        return HttpResponse.json(
          putSavedPage(savedBody as Record<string, unknown>),
        );
      }),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await screen.findByText("Step 1 of 4");
    const address = screen.getByLabelText("Page address");
    await user.clear(address);
    await user.type(address, "my-page");
    await user.click(
      screen.getByRole("button", { name: /^(Use this address|Continue)/ }),
    );

    await waitFor(() => {
      expect(savedBody).toMatchObject({
        enabled: false,
        slug: "my-page",
      });
    });
    expect(await screen.findByText("Step 2 of 4")).toBeInTheDocument();
    expect(mockTrack).toHaveBeenCalledWith("booking_setup_step_viewed", {
      step: "address",
      configured_host: false,
    });
    expect(mockTrack).toHaveBeenCalledWith("booking_setup_save_succeeded", {
      step: "address",
    });
    expect(mockTrack).toHaveBeenCalledWith("booking_setup_step_completed", {
      step: "address",
    });
    expect(mockTrack).toHaveBeenCalledWith("booking_setup_step_viewed", {
      step: "hours",
      configured_host: false,
    });
    expect(
      mockTrack.mock.calls.filter(
        (call) =>
          call[0] === "booking_setup_step_viewed" &&
          call[1]?.step === "address",
      ),
    ).toHaveLength(1);

    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(await screen.findByText("Step 1 of 4")).toBeInTheDocument();
    expect(
      mockTrack.mock.calls.filter(
        (call) =>
          call[0] === "booking_setup_step_viewed" &&
          call[1]?.step === "address",
      ),
    ).toHaveLength(2);
  });

  it("keeps step 1 and shows SLUG_TAKEN under the field", async () => {
    const user = userEvent.setup({ delay: null });
    userMetadataActions.set(healthyGoogleMetadata);

    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(unconfiguredPage())),
      http.put(bookingPageUrl, () =>
        HttpResponse.json(
          { code: "SLUG_TAKEN", message: "taken" },
          { status: 409 },
        ),
      ),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await user.click(
      await screen.findByRole("button", {
        name: /^(Use this address|Continue)/,
      }),
    );

    expect(await screen.findByText("Step 1 of 4")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      BOOKING_SAVE_ERROR_COPY.SLUG_TAKEN,
    );
    expect(mockTrack).toHaveBeenCalledWith("booking_setup_save_failed", {
      step: "address",
      reason: "slug_taken",
    });
    expect(
      screen.queryByRole("switch", { name: "Meeting page" }),
    ).not.toBeInTheDocument();
  });

  it("blocks Continue on an invalid slug with the parse message", async () => {
    const user = userEvent.setup({ delay: null });
    let putCount = 0;
    userMetadataActions.set(healthyGoogleMetadata);

    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(unconfiguredPage())),
      http.put(bookingPageUrl, () => {
        putCount += 1;
        return new HttpResponse(null, { status: 500 });
      }),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await screen.findByText("Step 1 of 4");
    const address = screen.getByLabelText("Page address");
    await user.clear(address);
    await user.type(address, "ab");
    await user.click(
      screen.getByRole("button", { name: /^(Use this address|Continue)/ }),
    );

    await waitFor(() => {
      expect(screen.getByLabelText("Page address")).toHaveAttribute(
        "aria-invalid",
        "true",
      );
    });
    expect(putCount).toBe(0);
    expect(screen.getByText("Step 1 of 4")).toBeInTheDocument();
    expect(mockTrack).toHaveBeenCalledWith("booking_setup_save_failed", {
      step: "address",
      reason: "validation",
    });
  });

  it("Mod+Enter on the address step saves a draft", async () => {
    const user = userEvent.setup({ delay: null });
    let savedBody: unknown;
    userMetadataActions.set(healthyGoogleMetadata);

    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(unconfiguredPage())),
      http.put(bookingPageUrl, async ({ request }) => {
        savedBody = await request.json();
        return HttpResponse.json(
          putSavedPage(savedBody as Record<string, unknown>),
        );
      }),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsWithShortcuts />
      </HotkeysProvider>,
      { wrapper },
    );

    await screen.findByLabelText("Page address");
    const modKey = resolveModifier("Mod") === "Meta" ? "Meta" : "Control";
    await user.keyboard(`{${modKey}>}{Enter}{/${modKey}}`);

    await waitFor(() => {
      expect(savedBody).toMatchObject({ enabled: false, slug: "hostuser" });
    });
    expect(await screen.findByText("Step 2 of 4")).toBeInTheDocument();
  });

  it("Enter inside the duration radiogroup does not advance while Space selects", async () => {
    const user = userEvent.setup({ delay: null });
    userMetadataActions.set(healthyGoogleMetadata);

    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(unconfiguredPage())),
      http.put(bookingPageUrl, async ({ request }) => {
        const body = await request.json();
        return HttpResponse.json(putSavedPage(body as Record<string, unknown>));
      }),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await user.click(
      await screen.findByRole("button", {
        name: /^(Use this address|Continue)/,
      }),
    );
    await user.click(
      screen.getByRole("button", { name: /^(Use this address|Continue)/ }),
    );
    expect(await screen.findByText("Step 3 of 4")).toBeInTheDocument();

    const durationGroup = screen.getByRole("radiogroup", {
      name: "Meeting duration",
    });
    const firstDuration = within(durationGroup).getByRole("radio", {
      name: "15 min",
    });
    firstDuration.focus();
    await user.keyboard("{Enter}");
    expect(screen.getByText("Step 3 of 4")).toBeInTheDocument();

    await user.keyboard(" ");
    expect(firstDuration).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText("Step 3 of 4")).toBeInTheDocument();
  });

  it("explains that paid meeting types may pause at the end of a Pro trial", async () => {
    mockedAppAccess = {
      kind: "server",
      status: "trialing",
      trialEndsAt: "2027-01-03T12:00:00.000Z",
      isReadOnly: false,
      isCardlessTrial: true,
    };
    userMetadataActions.set(healthyGoogleMetadata);
    server.use(
      http.get(bookingPageUrl, () =>
        HttpResponse.json({ ...savedOffPage(), enabled: true }),
      ),
    );
    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    const notice = await screen.findByText(/Your Pro trial ends/);
    expect(notice).toHaveTextContent(
      "Free meeting types remain available if your page is ready.",
    );
    expect(notice).toHaveTextContent(
      "New paid bookings may pause when your paid access ends.",
    );
  });

  it("lets a free host keep all three meeting types", async () => {
    mockedAppAccess = {
      kind: "server",
      status: "awaiting_checkout",
      trialEndsAt: null,
      isReadOnly: true,
    };
    userMetadataActions.set(healthyGoogleMetadata);
    server.use(
      http.get(bookingPageUrl, () =>
        HttpResponse.json({
          ...savedOffPage(),
          meetingTypes: [
            { id: "default", label: "Intro", durationMinutes: 30 },
            { id: "type-deep", label: "Deep dive", durationMinutes: 60 },
            { id: "type-check", label: "Check-in", durationMinutes: 15 },
          ],
        }),
      ),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    const list = await screen.findByRole("list", { name: "Meeting types" });
    expect(
      within(list)
        .getAllByRole("listitem")
        .map((row) => row.getAttribute("aria-label")),
    ).toEqual(["Intro", "Deep dive", "Check-in"]);
    expect(
      screen.queryByText(/Meetings Free includes one/),
    ).not.toBeInTheDocument();
  });

  it("publishes a free link without starting the Calendar trial", async () => {
    mockedAppAccess = {
      kind: "server",
      status: "awaiting_checkout",
      trialEndsAt: null,
      isReadOnly: true,
    };
    const user = userEvent.setup({ delay: null });
    const { port, mocks } = createTestToastPort();
    registerToastPort(port);
    const writeText = mock(() => Promise.resolve());
    setClipboard({ writeText });
    const savedBodies: unknown[] = [];
    userMetadataActions.set(healthyGoogleMetadata);

    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(unconfiguredPage())),
      http.put(bookingPageUrl, async ({ request }) => {
        const body = await request.json();
        savedBodies.push(body);
        return HttpResponse.json(putSavedPage(body as Record<string, unknown>));
      }),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await user.click(
      await screen.findByRole("button", {
        name: /^(Use this address|Continue)/,
      }),
    );
    await user.click(
      screen.getByRole("button", { name: /^(Use this address|Continue)/ }),
    );
    await user.click(
      screen.getByRole("button", { name: /^(Use this address|Continue)/ }),
    );
    expect(screen.getByText("Step 4 of 4")).toBeInTheDocument();
    expect(screen.getByText("Timezone")).toBeInTheDocument();
    expect(screen.getByText("UTC (UTC)")).toBeInTheDocument();
    await user.click(
      await screen.findByRole("button", { name: /Turn on and copy link/ }),
    );

    await waitFor(() => {
      expect(savedBodies.at(-1)).toMatchObject({
        enabled: true,
        durationMinutes: 30,
        weeklyAvailability: DEFAULT_WEEKLY_AVAILABILITY,
      });
    });
    expect(mockTrack).toHaveBeenCalledWith("booking_page_enabled", {
      first_time: true,
    });
    expect(mocks.toast).toHaveBeenCalledWith(
      "Your meeting page is live. Link copied.",
      expect.any(Object),
    );
    const meetingSwitch = await screen.findByRole("switch", {
      name: "Meeting page",
    });
    await waitFor(() => {
      expect(meetingSwitch).toHaveFocus();
    });
  });

  it("shows step 4 of 5 with the destination select for two writable calendars", async () => {
    const user = userEvent.setup({ delay: null });
    const secondCalendar = createMockCalendar({
      id: CalendarIdSchema.parse(createObjectIdString()),
      name: "Personal",
      accountEmail: "host@example.com",
    });
    userMetadataActions.set(healthyGoogleMetadata);

    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(unconfiguredPage())),
      http.put(bookingPageUrl, async ({ request }) => {
        const body = await request.json();
        return HttpResponse.json(putSavedPage(body as Record<string, unknown>));
      }),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [
      writableCalendar,
      secondCalendar,
    ]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await user.click(
      await screen.findByRole("button", {
        name: /^(Use this address|Continue)/,
      }),
    );
    await user.click(
      screen.getByRole("button", { name: /^(Use this address|Continue)/ }),
    );
    await user.click(
      screen.getByRole("button", { name: /^(Use this address|Continue)/ }),
    );
    expect(await screen.findByText("Step 4 of 5")).toBeInTheDocument();
    expect(screen.getByLabelText("Destination calendar")).toBeInTheDocument();
    await user.click(
      await screen.findByRole("button", {
        name: /^(Use this address|Continue)/,
      }),
    );
    expect(await screen.findByText("Step 5 of 5")).toBeInTheDocument();
    expect(screen.getByText("Timezone")).toBeInTheDocument();
    expect(screen.getByText("UTC (UTC)")).toBeInTheDocument();
  });

  it("shows the destination connect prompt and disables Continue with zero writable calendars", async () => {
    const user = userEvent.setup({ delay: null });
    setProviderAvailabilityForTests("google", "available", "connect");
    const readOnlyCalendar = createMockCalendar({
      id: CalendarIdSchema.parse(createObjectIdString()),
      name: "Shared",
      accountEmail: "host@example.com",
      access: "reader",
      capabilities: getCalendarCapabilities("reader"),
    });
    userMetadataActions.set(healthyGoogleMetadata);

    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(unconfiguredPage())),
      http.put(bookingPageUrl, async ({ request }) => {
        const body = await request.json();
        return HttpResponse.json(putSavedPage(body as Record<string, unknown>));
      }),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [readOnlyCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await user.click(
      await screen.findByRole("button", {
        name: /^(Use this address|Continue)/,
      }),
    );
    await user.click(
      screen.getByRole("button", { name: /^(Use this address|Continue)/ }),
    );
    await user.click(
      screen.getByRole("button", { name: /^(Use this address|Continue)/ }),
    );
    expect(await screen.findByText("Step 4 of 5")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Connect a calendar you can write to before going live.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: CONNECT_CALENDAR_LABEL.google }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /^(Use this address|Continue)/ }),
    ).toBeDisabled();
    expect(screen.queryByText("Step 5 of 5")).not.toBeInTheDocument();
  });

  it("keeps the go-live step visible when enable fails", async () => {
    const user = userEvent.setup({ delay: null });
    userMetadataActions.set(healthyGoogleMetadata);

    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(unconfiguredPage())),
      http.put(bookingPageUrl, async ({ request }) => {
        const body = (await request.json()) as { enabled?: boolean };
        if (body.enabled === true) {
          return HttpResponse.json(
            {
              code: "AVAILABILITY_REQUIRED",
              message: "Add weekly hours before turning on your meeting page.",
            },
            { status: 400 },
          );
        }
        return HttpResponse.json(putSavedPage(body as Record<string, unknown>));
      }),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await user.click(
      await screen.findByRole("button", {
        name: /^(Use this address|Continue)/,
      }),
    );
    await user.click(
      screen.getByRole("button", { name: /^(Use this address|Continue)/ }),
    );
    await user.click(
      screen.getByRole("button", { name: /^(Use this address|Continue)/ }),
    );
    await user.click(
      await screen.findByRole("button", { name: /Turn on and copy link/ }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      BOOKING_SAVE_ERROR_COPY.AVAILABILITY_REQUIRED,
    );
    expect(screen.getByText("Step 4 of 4")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(await screen.findByText("Step 3 of 4")).toBeInTheDocument();
  });

  it("prefills a suggested address for guest setup before sign-up", async () => {
    isSessionMocked = false;
    try {
      clearGuestMeetingSetupDraft();
      settingsActions.beginGuestMeetingSetup();
      const { wrapper } = createStoreWrapper();
      render(
        <HotkeysProvider>
          <BookingSettingsSection />
        </HotkeysProvider>,
        { wrapper },
      );

      const address = await screen.findByLabelText("Page address");
      expect(address.getAttribute("value")).toMatch(/^[a-z0-9-]{3,32}$/);
      expect(
        screen.getByRole("button", { name: /^Use this address/ }),
      ).toBeInTheDocument();
    } finally {
      isSessionMocked = true;
      settingsActions.closeSettings();
      clearGuestMeetingSetupDraft();
    }
  });

  it("measures only deliberate first-step attempts, validation, taken and success", async () => {
    const user = userEvent.setup({ delay: null });
    isSessionMocked = false;
    let checks = 0;
    try {
      clearGuestMeetingSetupDraft();
      settingsActions.beginGuestMeetingSetup();
      server.use(
        http.post(`${ENV_WEB.API_BASEURL}/booking/address-availability`, () =>
          HttpResponse.json({ available: ++checks > 1 }),
        ),
      );
      const { wrapper } = createStoreWrapper();
      render(
        <HotkeysProvider>
          <BookingSettingsSection />
        </HotkeysProvider>,
        { wrapper },
      );
      const address = await screen.findByLabelText("Page address");
      await user.clear(address);
      await user.type(address, "ab");
      expect(
        mockTrack.mock.calls.filter(
          ([event]) => event === "booking_setup_address_interaction",
        ),
      ).toEqual([]);
      await user.click(screen.getByRole("button", { name: "Continue" }));
      expect(mockTrack).toHaveBeenCalledWith("booking_setup_save_failed", {
        step: "address",
        reason: "validation",
      });
      expect(checks).toBe(0);

      await user.clear(address);
      await user.type(address, "taken-fixture");
      await user.click(
        screen.getByRole("button", { name: "Use this address" }),
      );
      expect(await screen.findByRole("alert")).toHaveTextContent(
        BOOKING_SAVE_ERROR_COPY.SLUG_TAKEN,
      );
      expect(mockTrack).toHaveBeenCalledWith("booking_setup_save_failed", {
        step: "address",
        reason: "slug_taken",
      });

      await user.clear(address);
      await user.type(address, "available-fixture");
      await user.click(
        screen.getByRole("button", { name: "Use this address" }),
      );
      expect(await screen.findByText("Step 2 of 4")).toBeInTheDocument();
      expect(mockTrack).toHaveBeenCalledWith("booking_setup_step_completed", {
        step: "address",
      });
      expect(checks).toBe(2);
      expect(
        mockTrack.mock.calls.filter(
          ([event]) => event === "booking_setup_address_interaction",
        ),
      ).toEqual(
        Array.from({ length: 3 }, () => [
          "booking_setup_address_interaction",
          { action: "continue", guest_preview: true },
        ]),
      );
    } finally {
      isSessionMocked = true;
      settingsActions.closeSettings();
      clearGuestMeetingSetupDraft();
    }
  });

  it("distinguishes an unavailable address check from choosing to continue anyway", async () => {
    const user = userEvent.setup({ delay: null });
    isSessionMocked = false;
    let checks = 0;
    try {
      clearGuestMeetingSetupDraft();
      settingsActions.beginGuestMeetingSetup();
      server.use(
        http.post(`${ENV_WEB.API_BASEURL}/booking/address-availability`, () => {
          checks += 1;
          return HttpResponse.json({}, { status: 503 });
        }),
      );
      const { wrapper } = createStoreWrapper();
      render(
        <HotkeysProvider>
          <BookingSettingsSection />
        </HotkeysProvider>,
        { wrapper },
      );
      await user.click(
        await screen.findByRole("button", { name: "Use this address" }),
      );
      expect(
        await screen.findByText(/We couldn't check this address right now/),
      ).toBeInTheDocument();
      const interactions = () =>
        mockTrack.mock.calls.filter(
          ([event]) => event === "booking_setup_address_interaction",
        );
      expect(interactions()).toEqual([
        [
          "booking_setup_address_interaction",
          { action: "continue", guest_preview: true },
        ],
        [
          "booking_setup_address_interaction",
          { action: "check_unavailable", guest_preview: true },
        ],
      ]);
      expect(screen.getByText("Step 1 of 4")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Continue anyway" }));
      expect(await screen.findByText("Step 2 of 4")).toBeInTheDocument();
      expect(checks).toBe(1);
      expect(interactions().at(-1)).toEqual([
        "booking_setup_address_interaction",
        { action: "continue_anyway", guest_preview: true },
      ]);
      expect(interactions()).toHaveLength(3);
      expect(mockTrack).toHaveBeenCalledWith("booking_setup_step_completed", {
        step: "address",
      });
    } finally {
      isSessionMocked = true;
      settingsActions.closeSettings();
      clearGuestMeetingSetupDraft();
    }
  });

  it("keeps guests from publishing a duration that doesn't fit their hours", async () => {
    const user = userEvent.setup({ delay: null });
    isSessionMocked = false;
    try {
      writeGuestMeetingSetupDraft({
        ...buildDefaultAdminPutInput(TimeZoneSchema.parse("UTC")),
        slug: "guest-host",
        weeklyAvailability: [{ weekday: 1, start: "09:00", end: "09:15" }],
      });
      settingsActions.beginGuestMeetingSetup();
      const { wrapper } = createStoreWrapper();
      render(
        <HotkeysProvider>
          <BookingSettingsSection />
        </HotkeysProvider>,
        { wrapper },
      );
      await user.click(
        await screen.findByRole("button", { name: "Use this address" }),
      );
      await user.click(screen.getByRole("button", { name: /^Continue$/ }));
      await user.click(screen.getByRole("radio", { name: "30 min" }));
      await user.click(screen.getByRole("button", { name: /^Continue$/ }));
      expect(screen.getByRole("alert")).toHaveTextContent(
        "This meeting is longer than any of your weekly time blocks.",
      );
      await user.click(screen.getByRole("radio", { name: "15 min" }));
      await user.click(screen.getByRole("button", { name: /^Continue$/ }));
      expect(
        screen.getByRole("heading", { name: "Ready to go live" }),
      ).toBeInTheDocument();
    } finally {
      isSessionMocked = true;
      settingsActions.closeSettings();
      clearGuestMeetingSetupDraft();
    }
  });

  it("returns a resumed guest to the address step when go-live finds it taken", async () => {
    const user = userEvent.setup({ delay: null });
    userMetadataActions.set(healthyGoogleMetadata);
    writeGuestMeetingSetupDraft({
      ...buildDefaultAdminPutInput(TimeZoneSchema.parse("UTC")),
      slug: "taken-name",
    });
    const savedBodies: { enabled?: boolean; slug?: string }[] = [];

    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(unconfiguredPage())),
      http.put(bookingPageUrl, async ({ request }) => {
        const body = (await request.json()) as {
          enabled?: boolean;
          slug?: string;
        };
        savedBodies.push(body);
        if (body.slug === "taken-name") {
          return HttpResponse.json(
            { code: "SLUG_TAKEN", message: "taken" },
            { status: 409 },
          );
        }
        return HttpResponse.json(putSavedPage(body as Record<string, unknown>));
      }),
    );

    try {
      const { wrapper, queryClient } = createStoreWrapper();
      queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
      // After createStoreWrapper, which resets the settings store.
      settingsActions.beginGuestMeetingSetup();
      render(
        <HotkeysProvider>
          <BookingSettingsSection />
        </HotkeysProvider>,
        { wrapper },
      );

      expect(await screen.findByText("Step 4 of 4")).toBeInTheDocument();
      await user.click(
        screen.getByRole("button", { name: /Turn on and copy link/ }),
      );

      expect(await screen.findByText("Step 1 of 4")).toBeInTheDocument();
      expect(screen.getByRole("alert")).toHaveTextContent(
        BOOKING_SAVE_ERROR_COPY.SLUG_TAKEN,
      );
      const address = screen.getByLabelText("Page address");
      await waitFor(() => {
        expect(address).toHaveFocus();
      });

      await user.clear(address);
      await user.type(address, "free-name");
      await user.click(
        screen.getByRole("button", { name: /^(Use this address|Continue)/ }),
      );
      expect(await screen.findByText("Step 2 of 4")).toBeInTheDocument();
      expect(savedBodies.at(-1)).toMatchObject({
        enabled: false,
        slug: "free-name",
      });
    } finally {
      settingsActions.closeSettings();
      clearGuestMeetingSetupDraft();
    }
  });

  it("PUTs slug when the host edits the page address", async () => {
    const user = userEvent.setup({ delay: null });
    let savedBody: unknown;
    userMetadataActions.set(healthyGoogleMetadata);

    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(savedOffPage())),
      http.put(bookingPageUrl, async ({ request }) => {
        savedBody = await request.json();
        return HttpResponse.json({
          ...(savedBody as object),
          isConfigured: true,
          suggestedSlug: "tyler-dane",
        });
      }),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    const address = await screen.findByLabelText("Meeting link");
    expect(address).toHaveValue("https://compasscalendar.com/meet/hostuser");
    expect(
      screen.queryByRole("heading", { name: "Your meeting page" }),
    ).not.toBeInTheDocument();
    await user.clear(address);
    await user.type(address, "https://compasscalendar.com/meet/tyler-dane");
    await user.click(
      screen.getByRole("button", { name: BOOKING_SAVE_CHANGES_LABEL }),
    );

    await waitFor(() => {
      expect(savedBody).toMatchObject({ slug: "tyler-dane" });
    });
  });

  it("blocks save on an invalid address, shows the inline error, and focuses the input", async () => {
    const user = userEvent.setup({ delay: null });
    let putCount = 0;
    userMetadataActions.set(healthyGoogleMetadata);

    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(savedOffPage())),
      http.put(bookingPageUrl, () => {
        putCount += 1;
        return new HttpResponse(null, { status: 500 });
      }),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    const address = await screen.findByLabelText("Meeting link");
    await user.clear(address);
    await user.type(address, `${window.location.origin}/meet/ab`);
    await user.tab();

    expect(
      screen.getByText("Use 3 to 32 lowercase letters, digits, or hyphens"),
    ).toHaveAttribute("role", "alert");
    expect(address).toHaveAttribute("aria-invalid", "true");

    await user.click(screen.getByRole("switch", { name: "Meeting page" }));
    expect(putCount).toBe(0);
    expect(document.activeElement).toBe(address);
  });

  it("renders SLUG_TAKEN inline, focuses the address, and does not toast", async () => {
    const user = userEvent.setup({ delay: null });
    const { port, mocks } = createTestToastPort();
    registerToastPort(port);
    userMetadataActions.set(healthyGoogleMetadata);

    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(savedOffPage())),
      http.put(bookingPageUrl, () =>
        HttpResponse.json(
          {
            code: "SLUG_TAKEN",
            message: "That address is already taken",
          },
          { status: 409 },
        ),
      ),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await user.click(
      await screen.findByRole("switch", { name: "Meeting page" }),
    );

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        BOOKING_SAVE_ERROR_COPY.SLUG_TAKEN,
      );
    });
    expect(mocks.error).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByLabelText("Meeting link"),
      );
    });
  });

  it("warns when a saved address changes, not on an unconfigured page", async () => {
    const user = userEvent.setup({ delay: null });
    userMetadataActions.set(healthyGoogleMetadata);

    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(unconfiguredPage())),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    const view = render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await screen.findByText("Step 1 of 4");
    const draftAddress = screen.getByLabelText("Page address");
    await user.clear(draftAddress);
    await user.type(draftAddress, "new-draft");
    expect(
      screen.queryByText(BOOKING_ADDRESS_CHANGE_WARNING),
    ).not.toBeInTheDocument();

    view.unmount();
    mockTrack.mockClear();

    const bookingUrl = "https://compasscalendar.com/meet/hostuser";
    server.use(
      http.get(bookingPageUrl, () =>
        HttpResponse.json({
          id: createObjectIdString(),
          slug: "hostuser",
          hostUserId: createObjectIdString(),
          enabled: true,
          durationMinutes: 30,
          destinationCalendarId: writableCalendar.id,
          blockingCalendarIds: [writableCalendar.id],
          timeZone: "America/New_York",
          weeklyAvailability: DEFAULT_WEEKLY_AVAILABILITY,
          minNoticeHours: 4,
          maxHorizonDays: 60,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          bookingUrl,
        }),
      ),
    );

    const live = createStoreWrapper();
    live.queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper: live.wrapper },
    );

    const liveAddressField = await screen.findByLabelText("Meeting link");
    await user.clear(liveAddressField);
    await user.type(
      liveAddressField,
      `${window.location.origin}/meet/new-address`,
    );
    const warning = await screen.findByText(BOOKING_ADDRESS_CHANGE_WARNING);
    expect(warning).toBeInTheDocument();
    expect(warning).toHaveAttribute("role", "status");
  });

  it("fires booking_settings_opened when the connect prompt mounts", async () => {
    setProviderAvailabilityForTests("google", "available", "connect");
    userMetadataActions.set({
      connections: [],
    });
    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(unconfiguredPage())),
    );

    const { wrapper } = createStoreWrapper();
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await screen.findByText(
      /Connect a Google account to enable your meeting page/,
    );
    expect(mockTrack).toHaveBeenCalledWith("booking_settings_opened", {
      has_connection: false,
      is_live: false,
      is_bookable: false,
      configured_host: false,
    });
  });

  it("fires booking_settings_opened for a live connected page", async () => {
    userMetadataActions.set(healthyGoogleMetadata);
    const bookingUrl = "https://compasscalendar.com/meet/hostuser";
    server.use(
      http.get(bookingPageUrl, () =>
        HttpResponse.json({
          id: createObjectIdString(),
          slug: "hostuser",
          hostUserId: createObjectIdString(),
          enabled: true,
          durationMinutes: 30,
          destinationCalendarId: writableCalendar.id,
          blockingCalendarIds: [writableCalendar.id],
          timeZone: "America/New_York",
          weeklyAvailability: DEFAULT_WEEKLY_AVAILABILITY,
          minNoticeHours: 4,
          maxHorizonDays: 60,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          bookingUrl,
        }),
      ),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await screen.findByLabelText("Meeting link");
    await waitFor(() => {
      expect(mockTrack).toHaveBeenCalledWith("booking_settings_opened", {
        has_connection: true,
        is_live: true,
        is_bookable: true,
        configured_host: true,
      });
    });
  });

  it("fires booking_page_enabled after wizard go live with first_time true", async () => {
    const user = userEvent.setup({ delay: null });
    userMetadataActions.set(healthyGoogleMetadata);
    const slug = "hostuser";
    const bookingUrl = `https://compasscalendar.com/meet/${slug}`;
    const writeText = mock(() => Promise.resolve());
    setClipboard({ writeText });

    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(unconfiguredPage())),
      http.put(bookingPageUrl, async ({ request }) =>
        HttpResponse.json({
          ...((await request.json()) as Record<string, unknown>),
          id: createObjectIdString(),
          slug,
          hostUserId: createObjectIdString(),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          bookingUrl,
        }),
      ),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await user.click(
      await screen.findByRole("button", {
        name: /^(Use this address|Continue)/,
      }),
    );
    await user.click(
      screen.getByRole("button", { name: /^(Use this address|Continue)/ }),
    );
    await user.click(
      screen.getByRole("button", { name: /^(Use this address|Continue)/ }),
    );
    await user.click(
      await screen.findByRole("button", { name: /Turn on and copy link/ }),
    );

    await waitFor(() => {
      expect(mockTrack).toHaveBeenCalledWith("booking_page_enabled", {
        first_time: true,
      });
    });
    expect(mockTrack).toHaveBeenCalledWith("booking_setup_step_completed", {
      step: "live",
    });
    expect(mockTrack).toHaveBeenCalledWith("booking_setup_save_succeeded", {
      step: "live",
    });
    expect(mockTrack).toHaveBeenCalledWith("booking_link_copied", {
      source: "save",
    });
  });

  it("fires booking_page_enabled with first_time false when a saved page turns on", async () => {
    const user = userEvent.setup({ delay: null });
    userMetadataActions.set(healthyGoogleMetadata);
    const bookingUrl = "https://compasscalendar.com/meet/hostuser";
    const writeText = mock(() => Promise.resolve());
    setClipboard({ writeText });

    server.use(
      http.get(bookingPageUrl, () =>
        HttpResponse.json({
          id: createObjectIdString(),
          slug: "hostuser",
          hostUserId: createObjectIdString(),
          enabled: false,
          durationMinutes: 30,
          destinationCalendarId: writableCalendar.id,
          blockingCalendarIds: [writableCalendar.id],
          timeZone: "America/New_York",
          weeklyAvailability: DEFAULT_WEEKLY_AVAILABILITY,
          minNoticeHours: 4,
          maxHorizonDays: 60,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          bookingUrl,
        }),
      ),
      http.put(bookingPageUrl, async ({ request }) =>
        HttpResponse.json({
          ...((await request.json()) as Record<string, unknown>),
          id: createObjectIdString(),
          slug: "hostuser",
          hostUserId: createObjectIdString(),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          bookingUrl,
        }),
      ),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await user.click(
      await screen.findByRole("switch", { name: "Meeting page" }),
    );

    await waitFor(() => {
      expect(mockTrack).toHaveBeenCalledWith("booking_page_enabled", {
        first_time: false,
      });
    });
  });

  it("always shows Mod+Enter keycaps on Save when hold-Mod hints are off", async () => {
    userMetadataActions.set(healthyGoogleMetadata);

    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(savedOffPage())),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);

    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    const save = await screen.findByRole("button", {
      name: BOOKING_SAVE_CHANGES_LABEL,
    });
    expect(save).toHaveAttribute(
      "aria-keyshortcuts",
      "Meta+Enter Control+Enter",
    );
    expect(within(save).getByText("Enter")).toBeInTheDocument();

    const durationLabel = screen.getByText("Duration");
    expect(within(durationLabel).queryByText("5")).not.toBeInTheDocument();
  });

  it("does not render shortcut chips on field labels, legends, or More options", async () => {
    const user = userEvent.setup({ delay: null });
    userMetadataActions.set(healthyGoogleMetadata);
    server.use(
      http.get(bookingPageUrl, () =>
        HttpResponse.json({ ...savedOffPage(), enabled: true }),
      ),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await screen.findByRole("switch", { name: "Meeting page" });
    await user.click(screen.getByText(BOOKING_MORE_OPTIONS_LABEL));

    expect(
      within(screen.getByText("Meeting link")).queryByText("U", {
        exact: true,
      }),
    ).toBeNull();

    for (const caption of [
      "Duration",
      "Meeting timezone",
      "Weekly hours",
      "Destination calendar",
      "Blocking calendars",
      "Minimum notice (hours)",
      "Maximum horizon (days)",
    ]) {
      const node = screen.getByText(caption);
      expect(within(node).queryByText("4", { exact: true })).toBeNull();
      expect(within(node).queryByText("5", { exact: true })).toBeNull();
      expect(within(node).queryByText("6", { exact: true })).toBeNull();
      expect(within(node).queryByText("7", { exact: true })).toBeNull();
      expect(within(node).queryByText("8", { exact: true })).toBeNull();
      expect(within(node).queryByText("9", { exact: true })).toBeNull();
      expect(within(node).queryByText("U", { exact: true })).toBeNull();
    }
    expect(
      within(screen.getByText(BOOKING_MORE_OPTIONS_LABEL)).queryByText("9", {
        exact: true,
      }),
    ).toBeNull();
  });

  it("does not copy the meeting link with Mod+U", async () => {
    const user = userEvent.setup({ delay: null });
    userMetadataActions.set(healthyGoogleMetadata);
    const writeText = mock(() => Promise.resolve());
    setClipboard({ writeText });
    server.use(
      http.get(bookingPageUrl, () =>
        HttpResponse.json({ ...savedOffPage(), enabled: true }),
      ),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsWithShortcuts />
      </HotkeysProvider>,
      { wrapper },
    );

    await screen.findByRole("button", { name: "Copy meeting link" });
    const modKey = resolveModifier("Mod") === "Meta" ? "Meta" : "Control";
    await user.keyboard(`{${modKey}>}u{/${modKey}}`);

    expect(writeText).not.toHaveBeenCalled();
  });

  it("toasts Use Copy to share your link when the clipboard fails after going live", async () => {
    const user = userEvent.setup({ delay: null });
    const { port, mocks } = createTestToastPort();
    registerToastPort(port);
    const writeText = mock(() => Promise.reject(new Error("denied")));
    setClipboard({ writeText });
    const bookingUrl = "https://compasscalendar.com/meet/hostuser";

    userMetadataActions.set(healthyGoogleMetadata);
    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(savedOffPage())),
      http.put(bookingPageUrl, async ({ request }) =>
        HttpResponse.json({
          ...((await request.json()) as Record<string, unknown>),
          id: createObjectIdString(),
          slug: "hostuser",
          hostUserId: createObjectIdString(),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          bookingUrl,
        }),
      ),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await user.click(
      await screen.findByRole("switch", { name: "Meeting page" }),
    );

    await waitFor(() => {
      expect(mocks.toast).toHaveBeenCalledWith(
        "Live. Use Copy to share your link.",
        expect.any(Object),
      );
    });
  });

  it("copies on publish without replacing the clipboard on later saves", async () => {
    const user = userEvent.setup({ delay: null });
    const { port, mocks } = createTestToastPort();
    registerToastPort(port);
    userMetadataActions.set(healthyGoogleMetadata);
    const slug = "hostuser";
    const bookingUrl = `https://compasscalendar.com/meet/${slug}`;
    const writeText = mock(() => Promise.resolve());
    setClipboard({ writeText });

    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(savedOffPage())),
      http.put(bookingPageUrl, async ({ request }) =>
        HttpResponse.json({
          ...((await request.json()) as Record<string, unknown>),
          id: createObjectIdString(),
          slug,
          hostUserId: createObjectIdString(),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          bookingUrl,
        }),
      ),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );
    await screen.findByRole("switch", { name: "Meeting page" });

    await user.click(screen.getByRole("switch", { name: "Meeting page" }));

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(bookingUrl);
    });

    await user.selectOptions(screen.getByLabelText("Duration"), "45");
    await user.click(
      screen.getByRole("button", { name: BOOKING_SAVE_CHANGES_LABEL }),
    );
    await waitFor(() => {
      expect(mocks.toast).toHaveBeenCalledWith(
        "Changes saved.",
        expect.any(Object),
      );
    });
    expect(writeText).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: "Copy meeting link" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(2));
  });

  it("does not claim a copy when the page has no link yet", async () => {
    const user = userEvent.setup({ delay: null });
    userMetadataActions.set(healthyGoogleMetadata);
    const writeText = mock(() => Promise.resolve());
    setClipboard({ writeText });
    let putCount = 0;

    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(savedOffPage())),
      // Saving while disabled allocates no slug, so the response carries no
      // bookingUrl and there is nothing to copy.
      http.put(bookingPageUrl, async ({ request }) => {
        putCount += 1;
        const body = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json({
          ...body,
          isConfigured: true,
          suggestedSlug: "hostuser",
        });
      }),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );
    await screen.findByRole("switch", { name: "Meeting page" });

    await user.selectOptions(screen.getByLabelText("Duration"), "45");
    await user.click(
      screen.getByRole("button", { name: BOOKING_SAVE_CHANGES_LABEL }),
    );

    await waitFor(() => {
      expect(putCount).toBe(1);
    });
    expect(writeText).not.toHaveBeenCalled();
  });

  it("labels a Google primary destination calendar with Google Meet in the chooser", async () => {
    const primary = createMockCalendar({
      name: "host@example.com",
      accountEmail: "host@example.com",
      isPrimary: true,
    });

    userMetadataActions.set(healthyGoogleMetadata);

    server.use(
      http.get(bookingPageUrl, () =>
        HttpResponse.json({
          ...savedOffPage(),
          destinationCalendarId: primary.id,
          blockingCalendarIds: [primary.id],
        }),
      ),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [primary]);

    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    const combobox = await screen.findByRole("combobox", {
      name: "Destination calendar",
    });
    const option = within(combobox).getByRole("option");
    expect(option.textContent).toBe("host@example.com (Google Meet)");
    expect(
      within(combobox).getByRole("group", {
        name: "host@example.com (Google)",
      }),
    ).toBeInTheDocument();
  });

  it("warns next to Destination calendar when it cannot mint Meet", async () => {
    const noMeet = createMockCalendar({
      name: "Resource room",
      accountEmail: "host@example.com",
      createsGoogleMeet: false,
    });

    userMetadataActions.set(healthyGoogleMetadata);

    server.use(
      http.get(bookingPageUrl, () =>
        HttpResponse.json({
          ...savedOffPage(),
          destinationCalendarId: noMeet.id,
          blockingCalendarIds: [noMeet.id],
        }),
      ),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [noMeet]);

    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    const warning =
      "This calendar cannot create a Google Meet link. Guests will get a calendar invite without a Meet URL.";
    await screen.findByRole("combobox", { name: "Destination calendar" });
    expect(screen.getByText(warning)).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: "Destination calendar" }),
    ).toHaveAccessibleDescription(warning);
  });

  it("labels an Apple destination with No video link and shows the iCloud hint", async () => {
    const appleCalendar = createMockCalendar({
      name: "Personal",
      accountEmail: "host@icloud.com",
      provider: "apple",
      conference: "none",
      createsGoogleMeet: false,
    });

    userMetadataActions.set({
      connections: [
        createMockConnection("host@icloud.com", { provider: "apple" }),
      ],
    });

    server.use(
      http.get(bookingPageUrl, () =>
        HttpResponse.json({
          ...savedOffPage(),
          destinationCalendarId: appleCalendar.id,
          blockingCalendarIds: [appleCalendar.id],
        }),
      ),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [appleCalendar]);

    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    const combobox = await screen.findByRole("combobox", {
      name: "Destination calendar",
    });
    expect(within(combobox).getByRole("option").textContent).toBe(
      "Personal (No video link)",
    );
    expect(
      screen.getByText(BOOKING_APPLE_DESTINATION_HINT),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: "Destination calendar" }),
    ).toHaveAccessibleDescription(BOOKING_APPLE_DESTINATION_HINT);
  });

  it("labels a Microsoft destination with Microsoft Teams in the chooser", async () => {
    const microsoftCalendar = createMockCalendar({
      name: "Work",
      accountEmail: "host@outlook.com",
      provider: "microsoft",
      conference: "teams",
      createsGoogleMeet: false,
    });

    userMetadataActions.set({
      connections: [
        createMockConnection("host@outlook.com", { provider: "microsoft" }),
      ],
    });

    server.use(
      http.get(bookingPageUrl, () =>
        HttpResponse.json({
          ...savedOffPage(),
          destinationCalendarId: microsoftCalendar.id,
          blockingCalendarIds: [microsoftCalendar.id],
        }),
      ),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [microsoftCalendar]);

    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    const combobox = await screen.findByRole("combobox", {
      name: "Destination calendar",
    });
    expect(within(combobox).getByRole("option").textContent).toBe(
      "Work (Microsoft Teams)",
    );
  });

  it("does not warn when the destination can mint Meet", async () => {
    userMetadataActions.set(healthyGoogleMetadata);

    server.use(
      http.get(bookingPageUrl, () =>
        HttpResponse.json({
          ...savedOffPage(),
          destinationCalendarId: writableCalendar.id,
          blockingCalendarIds: [writableCalendar.id],
        }),
      ),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);

    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await screen.findByRole("combobox", { name: "Destination calendar" });
    expect(
      screen.queryByText(/cannot create a Google Meet link/),
    ).not.toBeInTheDocument();
  });

  it("checks the Compass calendar by default on an unconfigured page", async () => {
    const compass = createMockCalendar({
      name: "Compass",
      provider: "local",
    });

    userMetadataActions.set(healthyGoogleMetadata);

    server.use(
      http.get(bookingPageUrl, () =>
        HttpResponse.json({
          ...savedOffPage(),
          destinationCalendarId: "000000000000000000000001",
          blockingCalendarIds: ["000000000000000000000001"],
        }),
      ),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [
      writableCalendar,
      compass,
    ]);

    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    expect(
      await screen.findByRole("checkbox", { name: "Compass" }),
    ).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Work" })).toBeChecked();
  });

  it("blocks enable without a destination calendar", async () => {
    const user = userEvent.setup({ delay: null });

    userMetadataActions.set(healthyGoogleMetadata);

    server.use(
      http.get(bookingPageUrl, () =>
        HttpResponse.json({
          ...savedOffPage(),
          destinationCalendarId: "000000000000000000000001",
          blockingCalendarIds: ["000000000000000000000001"],
          weeklyAvailability: [],
        }),
      ),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, []);

    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await screen.findByRole("switch", { name: "Meeting page" });
    await user.click(screen.getByRole("switch", { name: "Meeting page" }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Choose a destination calendar before enabling your meeting page.",
    );
    expect(
      screen.getByRole("switch", { name: "Meeting page" }),
    ).toHaveAttribute("aria-checked", "false");
  });

  it("blocks enabling a page with no weekly hours and does not PUT", async () => {
    const user = userEvent.setup({ delay: null });
    let putCount = 0;

    userMetadataActions.set(healthyGoogleMetadata);

    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(savedOffPage())),
      http.put(bookingPageUrl, () => {
        putCount += 1;
        return new HttpResponse(null, { status: 500 });
      }),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);

    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await screen.findByRole("switch", { name: "Meeting page" });
    for (const name of [
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
    ]) {
      await user.click(screen.getByRole("checkbox", { name }));
    }
    await user.click(screen.getByRole("switch", { name: "Meeting page" }));

    const hoursAlert = screen.getByRole("alert");
    expect(hoursAlert).toHaveTextContent(
      "Add weekly hours before turning on your meeting page.",
    );
    expect(findStickyAncestor(hoursAlert)).not.toBeNull();
    expect(putCount).toBe(0);
    expect(document.activeElement).toBe(screen.getByLabelText("Monday"));
    expect(
      screen.getByRole("switch", { name: "Meeting page" }),
    ).toHaveAttribute("aria-checked", "false");
  });

  it("renders Monday through Friday as 9-5 on a fresh unconfigured page", async () => {
    userMetadataActions.set(healthyGoogleMetadata);

    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(savedOffPage())),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);

    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    expect(
      await screen.findByRole("checkbox", { name: "Monday" }),
    ).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Tuesday" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Wednesday" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Thursday" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Friday" })).toBeChecked();
    expect(
      screen.getByRole("checkbox", { name: "Saturday" }),
    ).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Sunday" })).not.toBeChecked();
    expect(
      screen.getByRole("combobox", { name: "Monday start" }),
    ).toHaveDisplayValue("9:00 AM");
    expect(
      screen.getByRole("combobox", { name: "Monday end" }),
    ).toHaveDisplayValue("5:00 PM");
  });

  it("saves two Tuesday intervals when a second block is added", async () => {
    const user = userEvent.setup({ delay: null });
    let savedBody: { weeklyAvailability?: WeeklyAvailability } | undefined;

    userMetadataActions.set(healthyGoogleMetadata);

    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(savedOffPage())),
      http.put(bookingPageUrl, async ({ request }) => {
        savedBody = (await request.json()) as {
          weeklyAvailability?: WeeklyAvailability;
        };
        return HttpResponse.json({
          ...savedOffPage(),
          ...savedBody,
        });
      }),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);

    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await screen.findByRole("checkbox", { name: "Tuesday" });
    await user.click(
      screen.getByRole("button", { name: "Add hours to Tuesday" }),
    );
    await user.click(
      screen.getByRole("button", { name: BOOKING_SAVE_CHANGES_LABEL }),
    );

    await waitFor(() => {
      expect(
        savedBody?.weeklyAvailability?.filter((entry) => entry.weekday === 2),
      ).toEqual([
        { weekday: 2, start: "09:00", end: "17:00" },
        { weekday: 2, start: "18:00", end: "19:00" },
      ]);
    });
  });

  it("shows an error on PUT 403 without crashing Settings", async () => {
    const user = userEvent.setup({ delay: null });
    const { port, mocks } = createTestToastPort();
    registerToastPort(port);

    userMetadataActions.set(healthyGoogleMetadata);

    server.use(
      http.get(bookingPageUrl, () =>
        HttpResponse.json({
          ...savedOffPage(),
        }),
      ),
      http.put(bookingPageUrl, () =>
        HttpResponse.json(
          {
            code: "CALENDAR_NOT_CONNECTED",
            message:
              "Connect a healthy calendar account before enabling your meeting page",
          },
          { status: 403 },
        ),
      ),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);

    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await screen.findByRole("switch", { name: "Meeting page" });
    await user.click(screen.getByRole("switch", { name: "Meeting page" }));

    expect(
      screen.getByRole("switch", { name: "Meeting page" }),
    ).toHaveAttribute("aria-checked", "false");
    await waitFor(() => {
      expect(mocks.error).toHaveBeenCalledWith(
        "Could not save meeting settings. Please try again.",
        expect.any(Object),
      );
    });
    expect(String(mocks.error.mock.calls[0]?.[0])).not.toMatch(
      /Request failed for/,
    );
  });

  it("explains a blocking-calendar save failure without transport text", async () => {
    const user = userEvent.setup({ delay: null });
    const { port, mocks } = createTestToastPort();
    registerToastPort(port);

    userMetadataActions.set(healthyGoogleMetadata);

    server.use(
      http.get(bookingPageUrl, () =>
        HttpResponse.json({
          ...savedOffPage(),
        }),
      ),
      http.put(bookingPageUrl, () =>
        HttpResponse.json(
          {
            code: "BLOCKING_CALENDAR_INVALID",
            message: "Calendar is not readable",
          },
          { status: 400 },
        ),
      ),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);

    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await screen.findByRole("switch", { name: "Meeting page" });
    await user.click(screen.getByRole("switch", { name: "Meeting page" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "One of your blocking calendars can't be checked for busy times. Uncheck it and save again.",
      );
    });
    expect(mocks.error).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(
      screen.getByRole("checkbox", { name: "Work" }),
    );
  });

  it("shows an inline error for a cleared horizon field and blocks save", async () => {
    const user = userEvent.setup({ delay: null });
    let savedBody: unknown;

    userMetadataActions.set(healthyGoogleMetadata);
    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(savedOffPage())),
      http.put(bookingPageUrl, async ({ request }) => {
        savedBody = await request.json();
        return HttpResponse.json({
          ...(savedBody as object),
          isConfigured: true,
          suggestedSlug: "hostuser",
        });
      }),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);

    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    const horizon = await screen.findByLabelText("Maximum horizon (days)");
    await user.clear(horizon);

    expect(screen.getByText("Enter 1 to 60 days.")).toBeInTheDocument();
    expect(horizon).toHaveAttribute("aria-invalid", "true");

    await user.click(screen.getByRole("switch", { name: "Meeting page" }));
    expect(
      screen.getByText("Fix the highlighted number fields before saving."),
    ).toBeInTheDocument();
    expect(savedBody).toBeUndefined();

    await user.type(horizon, "30");
    expect(screen.queryByText("Enter 1 to 60 days.")).not.toBeInTheDocument();

    await user.click(screen.getByRole("switch", { name: "Meeting page" }));
    await waitFor(() => {
      expect(savedBody).toMatchObject({ maxHorizonDays: 30 });
    });
  });

  it("shows an inline error for out-of-range notice and blocks save", async () => {
    const user = userEvent.setup({ delay: null });
    let savedBody: unknown;

    userMetadataActions.set(healthyGoogleMetadata);
    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(savedOffPage())),
      http.put(bookingPageUrl, async ({ request }) => {
        savedBody = await request.json();
        return HttpResponse.json({
          ...(savedBody as object),
          isConfigured: true,
          suggestedSlug: "hostuser",
        });
      }),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);

    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    const notice = await screen.findByLabelText("Minimum notice (hours)");
    await user.clear(notice);
    await user.type(notice, "1441");

    expect(screen.getByText("Enter 0 to 1440 hours.")).toBeInTheDocument();
    expect(notice).toHaveAttribute("aria-invalid", "true");

    await user.click(screen.getByRole("switch", { name: "Meeting page" }));
    expect(
      screen.getByText("Fix the highlighted number fields before saving."),
    ).toBeInTheDocument();
    expect(savedBody).toBeUndefined();

    await user.clear(notice);
    await user.type(notice, "4");
    expect(
      screen.queryByText("Enter 0 to 1440 hours."),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("switch", { name: "Meeting page" }));
    await waitFor(() => {
      expect(savedBody).toMatchObject({ minNoticeHours: 4 });
    });
  });

  it("turns on a not-live page and toasts the live copy", async () => {
    const user = userEvent.setup({ delay: null });
    const { port, mocks } = createTestToastPort();
    registerToastPort(port);
    const writeText = mock(() => Promise.resolve());
    setClipboard({ writeText });
    let savedBody: unknown;
    const bookingUrl = "https://compasscalendar.com/meet/hostuser";

    userMetadataActions.set(healthyGoogleMetadata);
    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(savedOffPage())),
      http.put(bookingPageUrl, async ({ request }) => {
        savedBody = await request.json();
        return HttpResponse.json({
          ...(savedBody as object),
          id: createObjectIdString(),
          slug: "hostuser",
          hostUserId: createObjectIdString(),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          bookingUrl,
        });
      }),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await user.click(
      await screen.findByRole("switch", { name: "Meeting page" }),
    );

    await waitFor(() => {
      expect(savedBody).toMatchObject({ enabled: true });
    });
    expect(writeText).toHaveBeenCalledWith(bookingUrl);
    expect(mocks.toast).toHaveBeenCalledWith(
      "Your meeting page is live. Link copied.",
      expect.any(Object),
    );
  });

  it("keeps a copyable meeting link when a configured page is off", async () => {
    userMetadataActions.set(healthyGoogleMetadata);
    server.use(
      http.get(bookingPageUrl, () =>
        HttpResponse.json({
          enabled: false,
          durationMinutes: 30,
          destinationCalendarId: writableCalendar.id,
          blockingCalendarIds: [writableCalendar.id],
          timeZone: "UTC",
          weeklyAvailability: DEFAULT_WEEKLY_AVAILABILITY,
          minNoticeHours: 4,
          maxHorizonDays: 60,
          isConfigured: true,
          suggestedSlug: "hostuser",
        }),
      ),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    const meetingLink = await screen.findByLabelText("Meeting link");
    expect(meetingLink).toHaveValue(`${window.location.origin}/meet/hostuser`);
    expect(
      screen.getByRole("button", { name: "Copy meeting link" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Open meeting page" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText("Off. Guests can use this link once you turn it on."),
    ).toBeInTheDocument();
  });

  it("does not show a copyable meeting link on a first-run page", async () => {
    userMetadataActions.set(healthyGoogleMetadata);
    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(unconfiguredPage())),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    expect(
      await screen.findByRole("heading", { name: "Pick your address" }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Meeting link")).not.toBeInTheDocument();
  });

  it("updates the off-page meeting link when the slug is edited unsaved", async () => {
    const user = userEvent.setup({ delay: null });
    userMetadataActions.set(healthyGoogleMetadata);
    server.use(
      http.get(bookingPageUrl, () =>
        HttpResponse.json({
          enabled: false,
          durationMinutes: 30,
          destinationCalendarId: writableCalendar.id,
          blockingCalendarIds: [writableCalendar.id],
          timeZone: "UTC",
          weeklyAvailability: DEFAULT_WEEKLY_AVAILABILITY,
          minNoticeHours: 4,
          maxHorizonDays: 60,
          isConfigured: true,
          suggestedSlug: "hostuser",
        }),
      ),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    const meetingLink = await screen.findByLabelText("Meeting link");
    const savedUrl = `${window.location.origin}/meet/hostuser`;
    expect(meetingLink).toHaveValue(savedUrl);

    const address = screen.getByLabelText("Meeting link");
    await user.clear(address);
    await user.type(address, `${window.location.origin}/meet/newhost`);

    expect(screen.getByLabelText("Meeting link")).toHaveValue(
      `${window.location.origin}/meet/newhost`,
    );
  });

  it("turns off a live page", async () => {
    const user = userEvent.setup({ delay: null });
    const { port, mocks } = createTestToastPort();
    registerToastPort(port);
    let savedBody: unknown;
    const bookingUrl = "https://compasscalendar.com/meet/hostuser";

    userMetadataActions.set(healthyGoogleMetadata);
    server.use(
      http.get(bookingPageUrl, () =>
        HttpResponse.json({
          id: createObjectIdString(),
          slug: "hostuser",
          hostUserId: createObjectIdString(),
          enabled: true,
          durationMinutes: 30,
          destinationCalendarId: writableCalendar.id,
          blockingCalendarIds: [writableCalendar.id],
          timeZone: "UTC",
          weeklyAvailability: DEFAULT_WEEKLY_AVAILABILITY,
          minNoticeHours: 4,
          maxHorizonDays: 60,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          bookingUrl,
        }),
      ),
      http.put(bookingPageUrl, async ({ request }) => {
        savedBody = await request.json();
        return HttpResponse.json({
          id: createObjectIdString(),
          slug: "hostuser",
          hostUserId: createObjectIdString(),
          ...(savedBody as object),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          bookingUrl,
        });
      }),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await user.click(
      await screen.findByRole("switch", { name: "Meeting page" }),
    );

    await waitFor(() => {
      expect(savedBody).toMatchObject({ enabled: false });
    });
    await waitFor(() => {
      expect(mocks.toast).toHaveBeenCalledWith(
        "Meeting page turned off.",
        expect.any(Object),
      );
    });
  });

  it("saves changes while off without turning the page on", async () => {
    const user = userEvent.setup({ delay: null });
    let savedBody: unknown;
    userMetadataActions.set(healthyGoogleMetadata);
    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(savedOffPage())),
      http.put(bookingPageUrl, async ({ request }) => {
        savedBody = await request.json();
        return HttpResponse.json({
          ...(savedBody as object),
          isConfigured: true,
          suggestedSlug: "hostuser",
        });
      }),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await screen.findByRole("switch", { name: "Meeting page" });
    expect(
      screen.queryByRole("button", { name: "Turn on meeting page" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Save draft" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Turn off meeting page" }),
    ).not.toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText("Duration"), "45");
    await user.click(
      screen.getByRole("button", { name: BOOKING_SAVE_CHANGES_LABEL }),
    );

    await waitFor(() => {
      expect(savedBody).toMatchObject({
        durationMinutes: 45,
        enabled: false,
      });
    });
    expect(
      screen.getByRole("switch", { name: "Meeting page" }),
    ).toHaveAttribute("aria-checked", "false");
  });

  it("leaves the switch off when the server rejects enable", async () => {
    const user = userEvent.setup({ delay: null });
    userMetadataActions.set(healthyGoogleMetadata);

    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(savedOffPage())),
      http.put(bookingPageUrl, () =>
        HttpResponse.json(
          {
            code: "AVAILABILITY_REQUIRED",
            message: "Weekly availability is required",
          },
          { status: 400 },
        ),
      ),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await user.click(
      await screen.findByRole("switch", { name: "Meeting page" }),
    );

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        BOOKING_SAVE_ERROR_COPY.AVAILABILITY_REQUIRED,
      );
    });
    expect(
      screen.getByRole("switch", { name: "Meeting page" }),
    ).toHaveAttribute("aria-checked", "false");
  });

  it("does not focus or toggle the switch with Mod+4", async () => {
    const user = userEvent.setup({ delay: null });
    userMetadataActions.set(healthyGoogleMetadata);
    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(savedOffPage())),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsWithShortcuts />
      </HotkeysProvider>,
      { wrapper },
    );

    const control = await screen.findByRole("switch", {
      name: "Meeting page",
    });
    expect(control).toHaveAttribute("aria-checked", "false");

    const modKey = resolveModifier("Mod") === "Meta" ? "Meta" : "Control";
    await user.keyboard(`{${modKey}>}4{/${modKey}}`);

    expect(control).not.toHaveFocus();
    expect(control).toHaveAttribute("aria-checked", "false");
  });

  it("hides the blocking-calendar account caption for a single account", async () => {
    const user = userEvent.setup({ delay: null });
    userMetadataActions.set(healthyGoogleMetadata);
    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(savedOffPage())),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await user.click(await screen.findByText(BOOKING_MORE_OPTIONS_LABEL));

    const blocking = screen.getByRole("group", { name: "Blocking calendars" });
    expect(
      within(blocking).getByRole("checkbox", { name: "Work" }),
    ).toBeInTheDocument();
    expect(
      within(blocking).queryByText("host@example.com"),
    ).not.toBeInTheDocument();
  });

  it("shows blocking-calendar account captions when two accounts have calendars", async () => {
    const user = userEvent.setup({ delay: null });
    const secondCalendar = createMockCalendar({
      name: "Personal",
      accountEmail: "second@example.com",
    });
    userMetadataActions.set({
      connections: [
        createMockConnection("host@example.com"),
        createMockConnection("second@example.com"),
      ],
    });
    server.use(
      http.get(bookingPageUrl, () =>
        HttpResponse.json({
          ...savedOffPage(),
          blockingCalendarIds: [writableCalendar.id, secondCalendar.id],
        }),
      ),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [
      writableCalendar,
      secondCalendar,
    ]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await user.click(await screen.findByText(BOOKING_MORE_OPTIONS_LABEL));

    const blocking = screen.getByRole("group", { name: "Blocking calendars" });
    expect(
      within(blocking).getByRole("button", {
        name: "host@example.com (Google), 1 of 1 blocking",
      }),
    ).toBeInTheDocument();
    expect(
      within(blocking).getByRole("button", {
        name: "second@example.com (Google), 1 of 1 blocking",
      }),
    ).toBeInTheDocument();
    expect(
      within(blocking).getByRole("checkbox", { name: "Work" }),
    ).toBeInTheDocument();
    expect(
      within(blocking).getByRole("checkbox", { name: "Personal" }),
    ).toBeInTheDocument();
  });

  it("lists notice and horizon before blocking calendars in More options", async () => {
    const user = userEvent.setup({ delay: null });
    userMetadataActions.set(healthyGoogleMetadata);
    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(savedOffPage())),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await user.click(await screen.findByText(BOOKING_MORE_OPTIONS_LABEL));

    const notice = screen.getByLabelText("Minimum notice (hours)");
    const horizon = screen.getByLabelText("Maximum horizon (days)");
    const blocking = screen.getByRole("group", { name: "Blocking calendars" });
    expect(
      notice.compareDocumentPosition(blocking) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      horizon.compareDocumentPosition(blocking) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("checks a newly connected availability calendar as a blocker", async () => {
    const user = userEvent.setup({ delay: null });
    const microsoftCalendar = createMockCalendar({
      name: "Outlook",
      accountEmail: "host@outlook.com",
      provider: "microsoft",
      conference: "teams",
      createsGoogleMeet: false,
    });
    userMetadataActions.set({
      connections: [
        createMockConnection("host@example.com"),
        createMockConnection("host@outlook.com", { provider: "microsoft" }),
      ],
    });
    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(savedOffPage())),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await user.click(await screen.findByText(BOOKING_MORE_OPTIONS_LABEL));
    const blocking = screen.getByRole("group", { name: "Blocking calendars" });
    expect(
      within(blocking).getByRole("checkbox", { name: "Work" }),
    ).toBeChecked();

    queryClient.setQueryData(calendarQueryKeys.all, [
      writableCalendar,
      microsoftCalendar,
    ]);

    expect(
      await within(blocking).findByRole("checkbox", { name: "Outlook" }),
    ).toBeChecked();
  });

  it("keeps More options closed by default", async () => {
    userMetadataActions.set(healthyGoogleMetadata);
    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(savedOffPage())),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    const summary = await screen.findByText(BOOKING_MORE_OPTIONS_LABEL);
    const details = summary.closest("details");
    expect(details).not.toBeNull();
    expect(details).not.toHaveAttribute("open");
  });

  it("opens More options when a field inside the collapsed group becomes invalid", async () => {
    const user = userEvent.setup({ delay: null });
    userMetadataActions.set(healthyGoogleMetadata);
    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(savedOffPage())),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    const summary = await screen.findByText(BOOKING_MORE_OPTIONS_LABEL);
    const details = summary.closest("details");
    expect(details).not.toHaveAttribute("open");

    await user.clear(screen.getByLabelText("Maximum horizon (days)"));
    expect(details).toHaveAttribute("open");
  });

  it("renders DESTINATION_NOT_WRITABLE inline, focuses destination, and does not toast", async () => {
    const user = userEvent.setup({ delay: null });
    const { port, mocks } = createTestToastPort();
    registerToastPort(port);

    userMetadataActions.set(healthyGoogleMetadata);
    server.use(
      http.get(bookingPageUrl, () => HttpResponse.json(savedOffPage())),
      http.put(bookingPageUrl, () =>
        HttpResponse.json(
          {
            code: "DESTINATION_NOT_WRITABLE",
            message: "Calendar is not writable",
          },
          { status: 400 },
        ),
      ),
    );

    const { wrapper, queryClient } = createStoreWrapper();
    queryClient.setQueryData(calendarQueryKeys.all, [writableCalendar]);
    render(
      <HotkeysProvider>
        <BookingSettingsSection />
      </HotkeysProvider>,
      { wrapper },
    );

    await user.click(
      await screen.findByRole("switch", { name: "Meeting page" }),
    );

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        BOOKING_SAVE_ERROR_COPY.DESTINATION_NOT_WRITABLE,
      );
    });
    expect(mocks.error).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole("combobox", { name: "Destination calendar" }),
      );
    });
    const summary = screen.getByText(BOOKING_MORE_OPTIONS_LABEL);
    const details = summary.closest("details");
    expect(details).toHaveAttribute("open");
  });
});

describe("focusBookingField", () => {
  it("focuses the control inside a tagged wrapper", () => {
    const wrapper = document.createElement("div");
    wrapper.setAttribute(
      Object.keys(bookingFieldAttrs("hours"))[0] as string,
      "hours",
    );
    const input = document.createElement("input");
    wrapper.append(input);
    document.body.append(wrapper);

    expect(focusBookingField("hours")).toBe(true);
    expect(document.activeElement).toBe(input);
  });

  it("focuses a tagged control directly", () => {
    const select = document.createElement("select");
    select.setAttribute("data-booking-field", "duration");
    document.body.append(select);

    expect(focusBookingField("duration")).toBe(true);
    expect(document.activeElement).toBe(select);
  });

  it("focuses rather than clicks, so a checkbox is not toggled", () => {
    // The Settings idiom clicks its targets; that would flip these on the way
    // past, which is why this has its own focus-only helper.
    const label = document.createElement("label");
    label.setAttribute("data-booking-field", "enabled");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    label.append(checkbox);
    document.body.append(label);

    expect(focusBookingField("enabled")).toBe(true);
    expect(document.activeElement).toBe(checkbox);
    expect(checkbox.checked).toBe(false);
  });

  it("reports false when the field is not rendered", () => {
    expect(focusBookingField("link")).toBe(false);
  });

  it("opens an ancestor details element before focusing", () => {
    const details = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = "More options";
    const wrapper = document.createElement("div");
    wrapper.setAttribute("data-booking-field", "notice");
    const input = document.createElement("input");
    wrapper.append(input);
    details.append(summary, wrapper);
    document.body.append(details);

    expect(details.open).toBe(false);
    expect(focusBookingField("notice")).toBe(true);
    expect(details.open).toBe(true);
    expect(document.activeElement).toBe(input);
  });
});
