import "@testing-library/jest-dom";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type ProviderKind } from "@core/types/sync/identity.contracts";
import { createMockConnection } from "@web/__tests__/utils/factories/calendar.factory";
import { mockModuleForFile } from "@web/__tests__/utils/mock-module.test.util";
import { SessionContext } from "@web/auth/compass/session/session.context";
import {
  resetConnectAppleStoreForTests,
  useConnectAppleStore,
} from "@web/auth/providers/connect-apple.store";
import { CONNECT_OTHER_ICLOUD_LINK } from "@web/auth/providers/connect-icloud-fallback.copy";
import {
  missingPermissionsActions,
  resetMissingPermissionsStoreForTests,
} from "@web/auth/providers/missing-permissions.store";
import { CONNECT_CALENDAR_REASSURANCE } from "@web/auth/providers/provider-copy.util";
import * as realAvailableProviders from "@web/auth/providers/useAvailableConnectProviders";
import * as realConnectProvider from "@web/auth/providers/useConnectProvider";
import { userMetadataActions } from "@web/auth/state/user-metadata.store";
import { STORAGE_KEYS } from "@web/common/constants/storage.constants";
import { persistentBrowserStore } from "@web/common/storage/browser-key-value.store";
import { AuthModalContext } from "@web/components/AuthModal/hooks/useAuthModal";
import {
  CONNECT_CALENDAR_LATER_LABEL,
  CONNECT_CALENDAR_LATER_TOOLTIP,
  CONNECT_CALENDAR_PROMPT_SUBTITLE,
  CONNECT_CALENDAR_PROMPT_TITLE,
} from "@web/components/ConnectCalendarPrompt/ConnectCalendarPrompt";
import {
  CONNECT_CALENDAR_SNOOZE_MS,
  isConnectCalendarPromptSnoozed,
} from "@web/components/ConnectCalendarPrompt/connect-calendar.storage";
import {
  initialConnectCalendarPromptState,
  useConnectCalendarPromptStore,
} from "@web/components/ConnectCalendarPrompt/connect-calendar.store";
import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";

let available: ProviderKind[] = ["google", "microsoft", "apple"];
const mockConnectGoogle = mock();
const mockConnectMicrosoft = mock();
const mockConnectApple = mock();

mockModuleForFile(
  "@web/auth/providers/useAvailableConnectProviders",
  realAvailableProviders,
  { useAvailableConnectProviders: () => available },
);

const connectByKind: Record<ProviderKind, ReturnType<typeof mock>> = {
  google: mockConnectGoogle,
  microsoft: mockConnectMicrosoft,
  apple: mockConnectApple,
};

const buttonLabelByKind: Record<ProviderKind, string> = {
  google: "Connect Google Calendar",
  microsoft: "Connect Microsoft Calendar",
  apple: "Connect Apple Calendar",
};

mockModuleForFile(
  "@web/auth/providers/useConnectProvider",
  realConnectProvider,
  {
    useConnectProvider: (kind: ProviderKind) => ({
      state: "NOT_CONNECTED",
      isAvailable: true,
      isConnecting: false,
      isRefreshing: false,
      commandAction: null,
      connect: connectByKind[kind],
    }),
  },
);

const gateModuleUrl = new URL(
  `./ConnectCalendarPromptGate.tsx?test=${Math.random().toString(36).slice(2)}`,
  import.meta.url,
);
const { ConnectCalendarPromptGate: GateUnderTest } = (await import(
  gateModuleUrl.href
)) as typeof import("./ConnectCalendarPromptGate");

const emptyMetadata = {
  connections: [],
};

const oneConnection = createMockConnection("user@example.com");
const oneConnectionMetadata = {
  connections: [oneConnection],
};

const renderGate = (options?: { authenticated?: boolean }) => {
  const authenticated = options?.authenticated ?? true;

  return render(
    <SessionContext.Provider
      value={{ authenticated, setAuthenticated: mock() }}
    >
      <AuthModalContext.Provider
        value={{
          isOpen: false,
          currentView: "login",
          openModal: mock(),
          openStartTrialStep: mock(),
          closeModal: mock(),
          setView: mock(),
        }}
      >
        <GateUnderTest />
      </AuthModalContext.Provider>
    </SessionContext.Provider>,
  );
};

describe("ConnectCalendarPromptGate", () => {
  beforeEach(() => {
    available = ["google", "microsoft", "apple"];
    mockConnectGoogle.mockClear();
    mockConnectMicrosoft.mockClear();
    mockConnectApple.mockClear();
    useConnectCalendarPromptStore.setState({
      ...initialConnectCalendarPromptState,
      isSnoozed: false,
    });
    persistentBrowserStore.set(STORAGE_KEYS.FIRST_EVENT_DONE, "dismissed");
    persistentBrowserStore.set(
      STORAGE_KEYS.CONNECT_CALENDAR_PROMPT_SNOOZED_AT,
      "",
    );
    userMetadataActions.set(emptyMetadata);
    resetMissingPermissionsStoreForTests();
  });

  afterEach(() => {
    userMetadataActions.clear();
    resetMissingPermissionsStoreForTests();
    resetConnectAppleStoreForTests();
  });

  it("renders for a signed-in user with zero connections", () => {
    renderGate();

    expect(
      screen.getByRole("dialog", { name: CONNECT_CALENDAR_PROMPT_TITLE }),
    ).toBeInTheDocument();
    expect(screen.getByText(CONNECT_CALENDAR_PROMPT_TITLE)).toBeInTheDocument();
    expect(
      screen.getByText(CONNECT_CALENDAR_PROMPT_SUBTITLE),
    ).toBeInTheDocument();
    expect(screen.getByText(CONNECT_CALENDAR_REASSURANCE)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: CONNECT_OTHER_ICLOUD_LINK }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: CONNECT_CALENDAR_LATER_LABEL }),
    ).toBeInTheDocument();
  });

  it("does not render when the user already has a connection", () => {
    userMetadataActions.set(oneConnectionMetadata);
    renderGate();

    expect(
      screen.queryByRole("dialog", { name: CONNECT_CALENDAR_PROMPT_TITLE }),
    ).toBeNull();
  });

  it("waits for a confirmed connection list after a Sync outage", () => {
    userMetadataActions.set(oneConnectionMetadata);
    renderGate();

    act(() => userMetadataActions.set({}));
    expect(
      screen.queryByRole("dialog", { name: CONNECT_CALENDAR_PROMPT_TITLE }),
    ).toBeNull();

    act(() => userMetadataActions.set(emptyMetadata));
    expect(
      screen.getByRole("dialog", { name: CONNECT_CALENDAR_PROMPT_TITLE }),
    ).toBeInTheDocument();
  });

  it("does not render for an anonymous user", () => {
    renderGate({ authenticated: false });
    expect(
      screen.queryByRole("dialog", { name: CONNECT_CALENDAR_PROMPT_TITLE }),
    ).toBeNull();
  });

  it("does not render inside the snooze window", () => {
    persistentBrowserStore.set(
      STORAGE_KEYS.CONNECT_CALENDAR_PROMPT_SNOOZED_AT,
      String(Date.now()),
    );
    useConnectCalendarPromptStore.setState({
      isSnoozed: isConnectCalendarPromptSnoozed(),
    });
    renderGate();

    expect(
      screen.queryByRole("dialog", { name: CONNECT_CALENDAR_PROMPT_TITLE }),
    ).toBeNull();
  });

  it("renders again once the snooze window has passed", () => {
    persistentBrowserStore.set(
      STORAGE_KEYS.CONNECT_CALENDAR_PROMPT_SNOOZED_AT,
      String(Date.now() - CONNECT_CALENDAR_SNOOZE_MS - 1),
    );
    useConnectCalendarPromptStore.setState({
      isSnoozed: isConnectCalendarPromptSnoozed(),
    });
    renderGate();

    expect(
      screen.getByRole("dialog", { name: CONNECT_CALENDAR_PROMPT_TITLE }),
    ).toBeInTheDocument();
  });

  // Browsers that dismissed the prompt when dismissal was permanent still
  // hold the literal "true". They are exactly the users this change is for,
  // so it has to read as a lapsed snooze rather than hide the prompt forever.
  it("renders again for a browser carrying the legacy permanent dismissal", () => {
    persistentBrowserStore.set(
      STORAGE_KEYS.CONNECT_CALENDAR_PROMPT_SNOOZED_AT,
      "true",
    );
    useConnectCalendarPromptStore.setState({
      isSnoozed: isConnectCalendarPromptSnoozed(),
    });
    renderGate();

    expect(
      screen.getByRole("dialog", { name: CONNECT_CALENDAR_PROMPT_TITLE }),
    ).toBeInTheDocument();
  });

  it("does not render while the missing-permissions modal is open", () => {
    missingPermissionsActions.open("google");
    renderGate();

    expect(
      screen.queryByRole("dialog", { name: CONNECT_CALENDAR_PROMPT_TITLE }),
    ).toBeNull();
  });

  it("routes each provider button to its connect flow", async () => {
    const user = userEvent.setup();
    renderGate();

    await user.click(
      screen.getByRole("button", { name: buttonLabelByKind.google }),
    );
    expect(mockConnectGoogle).toHaveBeenCalledTimes(1);

    await user.click(
      screen.getByRole("button", { name: buttonLabelByKind.microsoft }),
    );
    expect(mockConnectMicrosoft).toHaveBeenCalledTimes(1);

    await user.click(
      screen.getByRole("button", { name: CONNECT_OTHER_ICLOUD_LINK }),
    );
    expect(useConnectAppleStore.getState().isOpen).toBe(true);
    expect(mockConnectApple).not.toHaveBeenCalled();
  });

  it("exposes skip guidance for hover and assistive tech", () => {
    renderGate();

    const skip = screen.getByRole("button", {
      name: CONNECT_CALENDAR_LATER_LABEL,
    });
    expect(skip).toHaveAttribute("title", CONNECT_CALENDAR_LATER_TOOLTIP);
  });

  it("records a snooze timestamp when the user skips for now", async () => {
    const user = userEvent.setup();
    const before = Date.now();
    renderGate();

    await user.click(
      screen.getByRole("button", { name: CONNECT_CALENDAR_LATER_LABEL }),
    );

    await waitFor(
      () => {
        const stored = Number(
          persistentBrowserStore.get(
            STORAGE_KEYS.CONNECT_CALENDAR_PROMPT_SNOOZED_AT,
          ),
        );
        expect(Number.isFinite(stored)).toBe(true);
        expect(stored).toBeGreaterThanOrEqual(before);
      },
      { timeout: 1000 },
    );
    expect(useConnectCalendarPromptStore.getState().isSnoozed).toBe(true);
  });
});
