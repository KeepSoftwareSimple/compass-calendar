import "@testing-library/jest-dom";
import { HotkeysProvider } from "@tanstack/react-hotkeys";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type ComponentProps, createRef } from "react";
import { buildDefaultAdminPutInput } from "@core/types/booking.contracts";
import { TimeZoneSchema } from "@core/types/domain-primitives";
import { type ProviderKind } from "@core/types/sync/identity.contracts";
import { createMockCalendar } from "@web/__tests__/utils/factories/calendar.factory";
import { mockModuleForFile } from "@web/__tests__/utils/mock-module.test.util";
import { SessionContext } from "@web/auth/compass/session/session.context";
import * as realAvailableProviders from "@web/auth/providers/useAvailableConnectProviders";
import * as realConnectProvider from "@web/auth/providers/useConnectProvider";
import { BOOKING_SAVE_ERROR_COPY } from "@web/booking/booking.query";
import { GUEST_DESTINATION_LABEL } from "@web/booking/setup/BookingSetupGoLiveStep";
import { BookingSetupWizard } from "@web/booking/setup/BookingSetupWizard";
import { GUEST_ADDRESS_SENTENCE } from "@web/booking/setup/setup-steps";
import { suggestGuestMeetingSetupSlug } from "@web/booking/suggest-meeting-setup-slug.util";
import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";

let available: ProviderKind[] = ["google"];
const mockConnectGoogle = mock();

mockModuleForFile(
  "@web/auth/providers/useAvailableConnectProviders",
  realAvailableProviders,
  { useAvailableConnectProviders: () => available },
);

mockModuleForFile(
  "@web/auth/providers/useConnectProvider",
  realConnectProvider,
  {
    useConnectProvider: (_kind: ProviderKind) => ({
      state: "NOT_CONNECTED",
      isAvailable: true,
      isConnecting: false,
      isRefreshing: false,
      commandAction: {
        label: "Connect Google Calendar",
        onSelect: mockConnectGoogle,
      },
      connect: mockConnectGoogle,
    }),
  },
);

const defaultForm = {
  ...buildDefaultAdminPutInput(TimeZoneSchema.parse("UTC")),
  slug: "hostuser",
};

const renderWizard = (
  props: Partial<ComponentProps<typeof BookingSetupWizard>> = {},
) => {
  const continueRef = createRef<HTMLButtonElement>();
  const onBack = mock(() => {});
  const onContinue = mock(() => {});
  const wizard = (
    currentProps: Partial<ComponentProps<typeof BookingSetupWizard>>,
  ) => (
    <SessionContext.Provider
      value={{ authenticated: true, setAuthenticated: mock() }}
    >
      <HotkeysProvider>
        <BookingSetupWizard
          bookingUrl={null}
          continueRef={continueRef}
          destinationCalendar={undefined}
          form={defaultForm}
          isPending={false}
          onAddressChange={mock(() => {})}
          onBack={onBack}
          onContinue={onContinue}
          onDestinationChange={mock(() => {})}
          onDurationChange={mock(() => {})}
          onHoursChange={mock(() => {})}
          setupError={null}
          setupStep="address"
          syncConnections={[]}
          writableCalendarCount={0}
          writableCalendars={[]}
          {...currentProps}
        />
      </HotkeysProvider>
    </SessionContext.Provider>
  );
  const { rerender } = render(wizard(props));
  return {
    continueRef,
    onBack,
    onContinue,
    rerenderWizard: (
      nextProps: Partial<ComponentProps<typeof BookingSetupWizard>>,
    ) => rerender(wizard({ ...props, ...nextProps })),
  };
};

beforeEach(() => {
  available = ["google"];
});

afterEach(() => {
  mockConnectGoogle.mockClear();
});

describe("BookingSetupWizard", () => {
  it("shows the zero-calendar destination step with connect and disabled Continue", async () => {
    renderWizard({ setupStep: "destination" });

    expect(
      screen.getByText(
        "Connect a calendar you can write to before going live.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Connect Google Calendar" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Continue/ })).toBeDisabled();
  });

  it("replaces the previous heading when navigating forward and back", () => {
    const { rerenderWizard } = renderWizard({ guestGoLive: true });
    const headings = () => screen.getAllByRole("heading", { level: 2 });
    expect(headings()).toHaveLength(1);
    expect(headings()[0]).toHaveTextContent("Pick your address");

    for (let round = 0; round < 2; round++) {
      rerenderWizard({ setupStep: "hours" });
      expect(headings()).toHaveLength(1);
      expect(headings()[0]).toHaveTextContent("When can people meet with you?");
      expect(
        screen.queryByText(GUEST_ADDRESS_SENTENCE),
      ).not.toBeInTheDocument();

      rerenderWizard({ setupStep: "address" });
      expect(headings()).toHaveLength(1);
      expect(headings()[0]).toHaveTextContent("Pick your address");
      expect(screen.getAllByText(GUEST_ADDRESS_SENTENCE)).toHaveLength(1);
      expect(screen.getByLabelText("Page address")).toHaveValue("hostuser");
    }
  });

  it("shows Back on step 2", async () => {
    const user = userEvent.setup({ delay: null });
    const { onBack } = renderWizard({
      setupStep: "hours",
      writableCalendarCount: 1,
    });

    const backButton = screen.getByRole("button", { name: "Back" });
    expect(backButton).toBeInTheDocument();
    await user.click(backButton);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("hides Back on step 1", () => {
    renderWizard({ setupStep: "address", writableCalendarCount: 1 });
    expect(
      screen.queryByRole("button", { name: "Back" }),
    ).not.toBeInTheDocument();
  });

  it("shows shortcuts on the buttons instead of a hint row", () => {
    renderWizard({ setupStep: "hours", writableCalendarCount: 1 });

    const back = screen.getByRole("button", { name: /^Back/ });
    expect(within(back).getByText("Esc")).toBeInTheDocument();
    expect(screen.queryByText("Next")).not.toBeInTheDocument();
  });

  it("uses guest go-live copy when guestGoLive is set", () => {
    renderWizard({
      setupStep: "live",
      guestGoLive: true,
      writableCalendarCount: 1,
    });

    expect(
      screen.getByRole("button", {
        name: "Publish your meeting page",
      }),
    ).toHaveAccessibleDescription("One free booking link. No card required.");
    expect(
      screen.getByText(
        "Review your settings. Your page turns on after sign-up.",
      ),
    ).toBeInTheDocument();
  });

  it("tells a guest they can keep or change the suggested address", () => {
    renderWizard({ guestGoLive: true, writableCalendarCount: 1 });

    expect(screen.getByText(GUEST_ADDRESS_SENTENCE)).toBeInTheDocument();
  });

  it("keeps the usual address sentence for a signed-in host", () => {
    renderWizard({ writableCalendarCount: 1 });

    expect(screen.queryByText(GUEST_ADDRESS_SENTENCE)).not.toBeInTheDocument();
  });

  it("shows a guest's suggested nautical link on the go-live step", () => {
    const suggested = suggestGuestMeetingSetupSlug();
    renderWizard({
      form: { ...defaultForm, slug: suggested },
      setupStep: "live",
      guestGoLive: true,
      writableCalendarCount: 1,
    });

    expect(screen.getByText(suggested, { exact: false })).toBeInTheDocument();
  });

  it("shows a guest's own typed address on the go-live step", () => {
    renderWizard({
      form: { ...defaultForm, slug: "jordan-lee" },
      setupStep: "live",
      guestGoLive: true,
      writableCalendarCount: 1,
    });

    expect(screen.getByText(/jordan-lee/)).toBeInTheDocument();
  });

  it("omits the trial note on a signed-in host's go-live step", () => {
    renderWizard({ setupStep: "live", writableCalendarCount: 1 });

    expect(
      screen.queryByText("One free booking link. No card required."),
    ).not.toBeInTheDocument();
  });

  it("does not name the guest's local calendar as the go-live destination", () => {
    const localCalendar = createMockCalendar({ name: "Compass" });
    renderWizard({
      destinationCalendar: localCalendar,
      setupStep: "live",
      guestGoLive: true,
      writableCalendarCount: 1,
      writableCalendars: [localCalendar],
    });

    expect(screen.getByText(GUEST_DESTINATION_LABEL)).toBeInTheDocument();
    expect(screen.queryByText("Compass")).not.toBeInTheDocument();
  });

  it("focuses Continue when the address is already valid", async () => {
    const { continueRef } = renderWizard({
      setupStep: "address",
      writableCalendarCount: 1,
    });

    await waitFor(() => {
      expect(document.activeElement).toBe(continueRef.current);
    });
    expect(
      screen.getByRole("button", { name: /^Use this address/ }),
    ).toBeInTheDocument();
  });

  it("focuses the address field after a SLUG_TAKEN error", async () => {
    renderWizard({
      forceAddressInvalid: true,
      setupError: BOOKING_SAVE_ERROR_COPY.SLUG_TAKEN,
      setupStep: "address",
      writableCalendarCount: 1,
    });

    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByLabelText("Page address"),
      );
    });
  });
});
