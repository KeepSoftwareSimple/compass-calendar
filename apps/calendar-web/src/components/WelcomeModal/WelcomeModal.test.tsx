import { QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type ReactNode } from "react";
import { createWebTestQueryClient } from "@web/__tests__/helpers/seed-app-config-for-tests";
import { dispatchMissingKey } from "@web/__tests__/utils/keyboard.test.util";
import {
  registerUseStartProviderAuthorizationForTests,
  resetUseStartProviderAuthorizationForTests,
} from "@web/auth/providers/authorization/useStartProviderAuthorization";
import {
  resetProviderAvailabilityForTests,
  setProviderAvailabilityForTests,
} from "@web/auth/providers/useIsProviderAvailable";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
} from "bun:test";

const mockOpenModal = mock();
const mockCloseModal = mock();
const mockSetView = mock();
const authModalState = { isOpen: false };
// mock.module is process-wide, not scoped to this file, and isn't reliably
// "restorable" afterward (another file's top-level dynamic import can race
// with this file's afterAll). So the factory spreads the real module's other
// exports (AuthModalContext, useAuthModalState, validateAuthSearch - needed
// by AuthModalProvider/router code elsewhere) and checks a flag on every
// useAuthModal() call instead of freezing the mock in at registration time.
const actualAuthModal = {
  ...(await import("@web/components/AuthModal/hooks/useAuthModal")),
};
let isAuthModalMocked = true;

mock.module("@web/components/AuthModal/hooks/useAuthModal", () => ({
  ...actualAuthModal,
  useAuthModal: (...args: unknown[]) =>
    isAuthModalMocked
      ? {
          isOpen: authModalState.isOpen,
          currentView: "login",
          openModal: mockOpenModal,
          closeModal: mockCloseModal,
          setView: mockSetView,
        }
      : // biome-ignore lint/correctness/useHookAtTopLevel: this is a mock.module factory, not a component - the flag is stable for the lifetime of any given render (it only flips once, in afterAll, after this file's components have unmounted).
        actualAuthModal.useAuthModal(...(args as [])),
}));

afterAll(() => {
  isAuthModalMocked = false;
});

const { WelcomeModal } =
  require("./WelcomeModal") as typeof import("./WelcomeModal");
const { FAQ_ITEMS } = require("./faq") as typeof import("./faq");
const { STORAGE_KEYS } =
  require("@web/common/constants/storage.constants") as typeof import("@web/common/constants/storage.constants");

const { useShortcutShowcaseStore, initialShortcutShowcaseState } =
  require("@web/components/ShortcutShowcase/showcase.store") as typeof import("@web/components/ShortcutShowcase/showcase.store");

const WELCOME_DIALOG = { name: "Welcome to Compass Calendar" };

function renderWelcomeModal() {
  const queryClient = createWebTestQueryClient();
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const utils = render(<WelcomeModal />, { wrapper: Wrapper });
  return {
    ...utils,
    rerenderWelcomeModal: () => utils.rerender(<WelcomeModal />),
  };
}

function wrapWelcomeModalUi(ui: ReactNode) {
  const queryClient = createWebTestQueryClient();
  return <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>;
}

// Account setup is available immediately, without opening the FAQ.
const goToChooseScreen = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole("button", { name: "Connect my calendar" }));
  expect(
    screen.getByRole("button", { name: "Continue as guest" }),
  ).toBeTruthy();
};

function setSignInAvailability(options: {
  google?: "available" | "unavailable";
  microsoft?: "available" | "unavailable";
  apple?: "available" | "unavailable";
}) {
  resetProviderAvailabilityForTests();
  setProviderAvailabilityForTests("google", options.google ?? "unavailable");
  setProviderAvailabilityForTests(
    "microsoft",
    options.microsoft ?? "unavailable",
  );
  setProviderAvailabilityForTests("apple", options.apple ?? "unavailable");
}

describe("WelcomeModal", () => {
  beforeEach(() => {
    localStorage.clear();
    mockOpenModal.mockClear();
    mockCloseModal.mockClear();
    authModalState.isOpen = false;
    window.history.replaceState(null, "", window.location.href);
    useShortcutShowcaseStore.setState(initialShortcutShowcaseState);
  });

  afterEach(() => {
    useShortcutShowcaseStore.setState(initialShortcutShowcaseState);
  });

  it("shows the new copy and the pixel pirate mascot", () => {
    renderWelcomeModal();

    expect(
      screen.getByRole("heading", {
        name: "The fast calendar",
      }),
    ).toBeTruthy();
    expect(screen.getByText(/Click a time to add an event/)).toBeTruthy();
    expect(screen.queryByText(/No clicks allowed/)).toBeNull();
    expect(screen.getByRole("img", { name: /pixel pirate/i })).toBeTruthy();
    expect(screen.getByText("No signup required")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Product Hunt/i })).toBeNull();
  });

  it("opens the auth modal from the Log in pill", async () => {
    const user = userEvent.setup();

    const { rerenderWelcomeModal } = renderWelcomeModal();

    await user.click(screen.getByRole("button", { name: "Log in" }));

    expect(mockOpenModal).toHaveBeenCalledWith("login");
    expect(localStorage.getItem(STORAGE_KEYS.HAS_SEEN_WELCOME)).toBe("true");
    // Stay mounted until auth actually opens so the calendar does not flash.
    expect(
      screen.getByRole("dialog", { name: "Welcome to Compass Calendar" }),
    ).toBeTruthy();

    // The welcome screen hides while the auth modal is open
    authModalState.isOpen = true;
    rerenderWelcomeModal();
    expect(
      screen.queryByRole("dialog", { name: "Welcome to Compass Calendar" }),
    ).toBeNull();
  });

  it("marks the Log in pill busy on the first click so a repeat click is inert", async () => {
    const user = userEvent.setup();
    renderWelcomeModal();
    const login = screen.getByRole("button", { name: "Log in" });
    expect(login.getAttribute("aria-busy")).toBe("false");

    await user.click(login);
    expect(login.getAttribute("aria-busy")).toBe("true");

    await user.click(login);
    expect(mockOpenModal).toHaveBeenCalledTimes(1);
  });

  it("marks the continue action busy while its fade runs", async () => {
    const user = userEvent.setup();
    renderWelcomeModal();
    await goToChooseScreen(user);
    const continueButton = screen.getByRole("button", {
      name: "Continue as guest",
    });
    expect(continueButton.getAttribute("aria-busy")).toBe("false");

    await user.click(continueButton);
    expect(continueButton.getAttribute("aria-busy")).toBe("true");

    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: "Welcome to Compass Calendar" }),
      ).toBeNull();
    });
    expect(useShortcutShowcaseStore.getState().isActive).toBe(false);
  });

  it("does not restore underlay focus when handing off to auth", async () => {
    const user = userEvent.setup();

    const { rerender } = render(
      <button type="button">Outside calendar</button>,
    );
    const outside = screen.getByRole("button", { name: "Outside calendar" });
    outside.focus();

    rerender(
      wrapWelcomeModalUi(
        <>
          <button type="button">Outside calendar</button>
          <WelcomeModal />
        </>,
      ),
    );
    expect(
      screen.getByRole("button", { name: "Open guest calendar" }),
    ).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Log in" }));
    authModalState.isOpen = true;
    rerender(
      wrapWelcomeModalUi(
        <>
          <button type="button">Outside calendar</button>
          <WelcomeModal />
        </>,
      ),
    );

    expect(
      screen.queryByRole("dialog", { name: "Welcome to Compass Calendar" }),
    ).toBeNull();
    expect(outside).not.toHaveFocus();
  });

  it("reappears when the auth modal closes (e.g. via the browser back button)", async () => {
    const user = userEvent.setup();

    const { rerenderWelcomeModal } = renderWelcomeModal();

    await user.click(screen.getByRole("button", { name: "Log in" }));
    authModalState.isOpen = true;
    rerenderWelcomeModal();
    expect(
      screen.queryByRole("dialog", { name: "Welcome to Compass Calendar" }),
    ).toBeNull();

    // Back press pops the ?auth= entry, which closes the auth modal
    authModalState.isOpen = false;
    rerenderWelcomeModal();
    expect(
      screen.getByRole("dialog", { name: "Welcome to Compass Calendar" }),
    ).toBeTruthy();
  });

  it("focuses direct guest entry and makes other paths optional", () => {
    renderWelcomeModal();

    expect(
      screen.getByRole("heading", { level: 1, name: "The fast calendar" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("heading", { name: "The fast calendar" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Open guest calendar" }),
    ).toHaveFocus();
    expect(screen.getByText(/No account needed/)).toBeTruthy();
    for (const name of [
      "Try a practice round",
      "Connect my calendar",
      "How it works",
    ]) {
      expect(screen.getByRole("button", { name })).toBeEnabled();
    }
    for (const name of [
      "Continue with email",
      "Continue with Google",
      "Continue as guest",
      "Who is Compass for?",
      "Back",
    ]) {
      expect(screen.queryByRole("button", { name })).toBeNull();
    }
    expect(screen.queryByRole("link", { name: "Terms" })).toBeNull();
  });

  it("advances through every step and FAQ row with pointer clicks only", async () => {
    const user = userEvent.setup();
    renderWelcomeModal();

    await user.click(screen.getByRole("button", { name: "How it works" }));
    expect(
      screen.getByRole("heading", { name: "How Compass Calendar works" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Get one free with Compass Meetings" }),
    ).toHaveAttribute("href", "/meetings?meetingSetup=1");

    for (const [index, item] of FAQ_ITEMS.entries()) {
      const row = screen.getByRole("button", { name: item.question });
      await user.click(within(row).getByText(String(index + 1)));
      expect(row).toHaveAttribute("aria-expanded", "true");
      await new Promise((resolve) => setTimeout(resolve, 350));
      await user.click(row);
      expect(row).toHaveAttribute("aria-expanded", "false");
    }

    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(
      screen.getByRole("heading", { name: "Let's get started" }),
    ).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(
      screen.getByRole("heading", { name: "How Compass Calendar works" }),
    ).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Next" }));

    await user.click(screen.getByRole("button", { name: "Continue as guest" }));

    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: "Welcome to Compass Calendar" }),
      ).toBeNull();
    });
    expect(useShortcutShowcaseStore.getState().isActive).toBe(false);
  });

  it("opens the guest calendar with Enter after clicking non-button modal content", async () => {
    const user = userEvent.setup();
    renderWelcomeModal();

    const dialog = screen.getByRole("dialog", WELCOME_DIALOG);
    await user.click(
      screen.getByRole("heading", { name: "The fast calendar" }),
    );
    expect(dialog).toHaveFocus();

    await user.keyboard("{Enter}");
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(useShortcutShowcaseStore.getState().isActive).toBe(false);
  });

  it("does not advance with Enter when Log in is focused", async () => {
    const user = userEvent.setup();
    renderWelcomeModal();

    await user.tab({ shift: true });
    const logIn = screen.getByRole("button", { name: "Log in" });
    expect(logIn).toHaveFocus();

    await user.keyboard("{Enter}");
    expect(mockOpenModal).toHaveBeenCalledWith("login");
    expect(
      screen.getByRole("heading", { name: "The fast calendar" }),
    ).toBeTruthy();
  });

  it("lets users visit the FAQ and account choices, and Escape steps back", async () => {
    const user = userEvent.setup();
    renderWelcomeModal();

    await user.click(screen.getByRole("button", { name: "How it works" }));
    expect(
      screen.getByRole("heading", { name: "How Compass Calendar works" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Who is Compass for?" }),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Next" })).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(
      screen.getByRole("heading", { name: "Let's get started" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("heading", { name: "Let's get started" }),
    ).toBeTruthy();
    expect(screen.queryByText("Connect a calendar or start fresh")).toBeNull();
    expect(screen.getByRole("button", { name: "Back" }).parentElement).toBe(
      screen.getByRole("button", { name: "Log in" }).parentElement,
    );
    expect(
      screen.queryByText(
        "If you view your calendar in Apple Calendar, it may still be hosted by Google or Microsoft.",
      ),
    ).toBeNull();
    expect(screen.queryByText(/You can sign up later/)).toBeNull();
    expect(screen.getByRole("link", { name: "Terms" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Pricing" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Privacy" })).toBeTruthy();
    expect(
      screen.queryByRole("link", { name: "Practice the shortcuts" }),
    ).toBeNull();
    expect(screen.queryByRole("link", { name: "GitHub" })).toBeNull();
    expect(
      screen.getByRole("button", { name: "Continue with email" }),
    ).toHaveFocus();

    await user.keyboard("{Escape}");
    expect(
      screen.getByRole("heading", { name: "How Compass Calendar works" }),
    ).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(
      screen.getByRole("heading", { name: "The fast calendar" }),
    ).toBeTruthy();

    // Escape on the first screen is a no-op: the dialog stays and nothing
    // starts the practice game behind the visitor's back.
    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog", WELCOME_DIALOG)).toBeTruthy();
    expect(
      screen.getByRole("heading", { name: "The fast calendar" }),
    ).toBeTruthy();
    expect(useShortcutShowcaseStore.getState().isActive).toBe(false);
    expect(localStorage.getItem(STORAGE_KEYS.HAS_SEEN_WELCOME)).toBeNull();
  });

  it("ignores the auth shortcuts before the last screen, except Log in", async () => {
    const user = userEvent.setup();
    renderWelcomeModal();

    await user.keyboard("s");
    await user.keyboard("u");
    await user.keyboard("g");

    expect(mockOpenModal).not.toHaveBeenCalled();
    expect(useShortcutShowcaseStore.getState().isActive).toBe(false);
    expect(localStorage.getItem(STORAGE_KEYS.HAS_SEEN_WELCOME)).toBeNull();
    expect(
      screen.getByRole("heading", { name: "The fast calendar" }),
    ).toBeTruthy();

    await user.keyboard("i");
    expect(mockOpenModal).toHaveBeenCalledWith("login");
  });

  it("toggles FAQ with digits only on the second screen", async () => {
    const user = userEvent.setup();
    renderWelcomeModal();

    await user.keyboard("1");
    await user.click(screen.getByRole("button", { name: "How it works" }));

    // The press on screen 1 did not pre-open the row.
    const question = screen.getByRole("button", {
      name: "Who is Compass for?",
    });
    expect(question).toHaveAttribute("aria-expanded", "false");

    await user.keyboard("1");
    expect(question).toHaveAttribute("aria-expanded", "true");
  });

  it("lets the mouse through on the welcome overlay", () => {
    renderWelcomeModal();

    expect(
      screen.getByRole("button", { name: "Open guest calendar" }),
    ).toBeEnabled();
  });

  it("expands and collapses FAQ answers on the second screen", async () => {
    const user = userEvent.setup();

    renderWelcomeModal();
    await user.click(screen.getByRole("button", { name: "How it works" }));

    const questionButton = screen.getByRole("button", {
      name: "Who is Compass for?",
    });
    const answerId = questionButton.getAttribute("aria-controls");
    expect(answerId).toBeTruthy();

    const answer = document.getElementById(answerId as string);
    expect(questionButton).toHaveAttribute("aria-expanded", "false");
    expect(answer).toHaveAttribute("aria-hidden", "true");
    expect(answer).toHaveAttribute("data-state", "closed");

    await user.click(questionButton);

    expect(questionButton).toHaveAttribute("aria-expanded", "true");
    expect(answer).toHaveAttribute("aria-hidden", "false");
    expect(answer).toHaveAttribute("data-state", "open");
    expect(screen.getByText(/Compass is for anyone who wants/)).toBeTruthy();

    await new Promise((resolve) => setTimeout(resolve, 350));
    await user.click(questionButton);

    expect(questionButton).toHaveAttribute("aria-expanded", "false");
    expect(answer).toHaveAttribute("aria-hidden", "true");
    expect(answer).toHaveAttribute("data-state", "closed");
  });

  it("keeps a FAQ answer open after a double-click", async () => {
    const user = userEvent.setup();

    renderWelcomeModal();
    await user.click(screen.getByRole("button", { name: "How it works" }));

    const questionButton = screen.getByRole("button", {
      name: "Who is Compass for?",
    });

    await user.dblClick(questionButton);

    expect(questionButton).toHaveAttribute("aria-expanded", "true");
  });

  it("closes a FAQ answer when a second click arrives after the guard", async () => {
    const user = userEvent.setup();

    renderWelcomeModal();
    await user.click(screen.getByRole("button", { name: "How it works" }));

    const questionButton = screen.getByRole("button", {
      name: "Who is Compass for?",
    });

    await user.click(questionButton);
    expect(questionButton).toHaveAttribute("aria-expanded", "true");

    await new Promise((resolve) => setTimeout(resolve, 350));
    await user.click(questionButton);

    expect(questionButton).toHaveAttribute("aria-expanded", "false");
  });

  it("lets a digit key toggle the same FAQ twice in a row", async () => {
    const user = userEvent.setup();
    renderWelcomeModal();

    await user.click(screen.getByRole("button", { name: "How it works" }));

    const question = screen.getByRole("button", {
      name: "Who is Compass for?",
    });

    await user.keyboard("1");
    expect(question).toHaveAttribute("aria-expanded", "true");

    await user.keyboard("1");
    expect(question).toHaveAttribute("aria-expanded", "false");
  });

  it("keeps account-choice shortcut keycaps hidden until hover or focus", async () => {
    const user = userEvent.setup();
    setSignInAvailability({ google: "available" });
    renderWelcomeModal();
    await goToChooseScreen(user);

    for (const [name, key] of [
      ["Continue with Google", "Enter"],
      ["Continue with email", "U"],
      ["Log in", "i"],
      ["Back", "Esc"],
      ["Continue as guest", "S"],
    ] as const) {
      const hint = within(screen.getByRole("button", { name })).getByText(key);
      expect(hint).toHaveClass(
        "opacity-0",
        "group-hover:opacity-100",
        "group-focus-visible:opacity-100",
      );
    }
    for (const [name, key] of [
      ["Pricing", "P"],
      ["Privacy", "0"],
      ["Terms", "T"],
    ] as const) {
      const hint = within(screen.getByRole("link", { name })).getByText(key);
      expect(hint.parentElement).toHaveClass(
        "opacity-0",
        "group-hover:opacity-100",
      );
    }
    resetProviderAvailabilityForTests();
  });

  it("opens sign up with the U shortcut", async () => {
    const user = userEvent.setup();
    setSignInAvailability({ google: "available" });
    renderWelcomeModal();
    await goToChooseScreen(user);

    await user.keyboard("u");

    expect(mockOpenModal).toHaveBeenCalledWith("signUp");
    expect(localStorage.getItem(STORAGE_KEYS.HAS_SEEN_WELCOME)).toBe("true");
  });

  it("does not ask about weekly reflections before sign-up", async () => {
    const user = userEvent.setup();
    setSignInAvailability({ google: "available" });
    renderWelcomeModal();
    await goToChooseScreen(user);

    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.queryByText(/weekly reflection/i)).not.toBeInTheDocument();
  });

  it("opens log in with the I shortcut", async () => {
    const user = userEvent.setup();
    renderWelcomeModal();

    await user.keyboard("i");

    expect(mockOpenModal).toHaveBeenCalledWith("login");
    expect(localStorage.getItem(STORAGE_KEYS.HAS_SEEN_WELCOME)).toBe("true");
  });

  it("starts shortcut practice only when explicitly chosen", async () => {
    const user = userEvent.setup();

    renderWelcomeModal();
    await user.click(
      screen.getByRole("button", { name: "Try a practice round" }),
    );

    expect(
      screen.queryByRole("heading", { name: "Essential shortcuts" }),
    ).toBeNull();

    expect(localStorage.getItem(STORAGE_KEYS.HAS_SEEN_WELCOME)).toBe("true");
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: "Welcome to Compass Calendar" }),
      ).toBeNull();
    });
    expect(useShortcutShowcaseStore.getState().isActive).toBe(true);
    expect(
      localStorage.getItem(STORAGE_KEYS.HAS_SEEN_SHORTCUT_SHOWCASE),
    ).not.toBe("true");
  });

  it("does not submit signup when Enter follows S during the guest transition", async () => {
    const user = userEvent.setup();
    renderWelcomeModal();
    await goToChooseScreen(user);
    await user.keyboard("s{Enter}");
    expect(mockOpenModal).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.queryByRole("dialog", WELCOME_DIALOG)).toBeNull(),
    );
  });

  it("does not start practice if explore is pressed after login before auth opens", async () => {
    const user = userEvent.setup();
    renderWelcomeModal();
    await goToChooseScreen(user);

    await user.keyboard("i");
    expect(mockOpenModal).toHaveBeenCalledWith("login");
    expect(
      screen.getByRole("dialog", { name: "Welcome to Compass Calendar" }),
    ).toBeTruthy();

    await user.keyboard("s");
    await act(async () => {
      await new Promise((resolve) => {
        setTimeout(resolve, 500);
      });
    });
    expect(useShortcutShowcaseStore.getState().isActive).toBe(false);
  });

  it("does not mark the practice seen when logging in", async () => {
    const user = userEvent.setup();
    renderWelcomeModal();

    await user.keyboard("i");

    expect(mockOpenModal).toHaveBeenCalledWith("login");
    expect(
      localStorage.getItem(STORAGE_KEYS.HAS_SEEN_SHORTCUT_SHOWCASE),
    ).not.toBe("true");
  });

  it("does not queue shortcut practice from signup", async () => {
    const user = userEvent.setup();
    renderWelcomeModal();
    await goToChooseScreen(user);

    await user.click(
      screen.getByRole("button", { name: "Continue with email" }),
    );

    expect(mockOpenModal).toHaveBeenCalledWith("signUp");
    expect(useShortcutShowcaseStore.getState().isActive).toBe(false);
    expect(
      localStorage.getItem(STORAGE_KEYS.HAS_SEEN_SHORTCUT_SHOWCASE),
    ).not.toBe("true");
    expect(
      localStorage.getItem(STORAGE_KEYS.SHORTCUT_SHOWCASE_STEP),
    ).toBeNull();
  });

  it("ignores KeyboardEvents with no key instead of throwing", () => {
    renderWelcomeModal();
    const getStarted = screen.getByRole("button", {
      name: "Open guest calendar",
    });

    expect(() => {
      act(() => {
        dispatchMissingKey("keydown", getStarted);
      });
    }).not.toThrow();

    expect(mockOpenModal).not.toHaveBeenCalled();
    expect(localStorage.getItem(STORAGE_KEYS.HAS_SEEN_WELCOME)).toBeNull();
  });

  it("ignores the shortcut keys when a modifier is held", async () => {
    const user = userEvent.setup();
    renderWelcomeModal();

    await user.keyboard("{Meta>}u{/Meta}");

    expect(mockOpenModal).not.toHaveBeenCalled();
    expect(localStorage.getItem(STORAGE_KEYS.HAS_SEEN_WELCOME)).toBeNull();
  });

  it("focuses the signup primary on step 3 and keeps Tab inside the dialog", async () => {
    const user = userEvent.setup();
    setSignInAvailability({ google: "available" });

    render(
      wrapWelcomeModalUi(
        <>
          <button type="button">Outside calendar</button>
          <WelcomeModal />
        </>,
      ),
    );

    await goToChooseScreen(user);

    const trialPrimary = screen.getByRole("button", {
      name: "Continue with Google",
    });
    expect(trialPrimary).toHaveFocus();

    const terms = screen.getByRole("link", { name: "Terms" });
    terms.focus();
    expect(terms).toHaveFocus();

    await user.tab();
    expect(screen.getByRole("button", { name: "Back" })).toHaveFocus();
    expect(
      screen.getByRole("button", { name: "Outside calendar" }),
    ).not.toHaveFocus();
    resetProviderAvailabilityForTests();
  });

  describe("with sign-in providers configured", () => {
    const startGoogleAuthorization = mock();
    const startMicrosoftAuthorization = mock();
    const startAppleAuthorization = mock();

    beforeEach(() => {
      startGoogleAuthorization.mockClear();
      startMicrosoftAuthorization.mockClear();
      startAppleAuthorization.mockClear();
      registerUseStartProviderAuthorizationForTests((provider) => ({
        loading: false,
        startAuthorization: {
          google: startGoogleAuthorization,
          microsoft: startMicrosoftAuthorization,
          apple: startAppleAuthorization,
        }[provider],
      }));
      setSignInAvailability({ google: "available" });
    });

    afterEach(() => {
      // Unmount before restoring the seams. resetProviderAvailabilityForTests
      // emits synchronously, so a still-mounted modal would re-render against
      // the real hook after the mock had already rendered without one, and
      // React would throw "Should have a queue" on the hook-count change.
      cleanup();
      resetUseStartProviderAuthorizationForTests();
      resetProviderAvailabilityForTests();
    });

    it("leads with the Google signup primary and keeps explore quiet", async () => {
      const user = userEvent.setup();
      renderWelcomeModal();
      await goToChooseScreen(user);

      const trialPrimary = screen.getByRole("button", {
        name: "Continue with Google",
      });
      expect(trialPrimary).toHaveFocus();
      expect(screen.getByText("Free Calendar. No card required.")).toBeTruthy();
      expect(within(trialPrimary).getByText("Enter")).toBeTruthy();
      const explore = screen.getByRole("button", {
        name: "Continue as guest",
      });
      expect(explore).not.toHaveClass("c-button-primary");
      expect(explore).not.toHaveClass("c-button");
      expect(within(explore).getByText("S")).toBeTruthy();
      const emailSignUp = screen.getByRole("button", {
        name: "Continue with email",
      });
      expect(
        emailSignUp.compareDocumentPosition(explore) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(
        screen.getAllByRole("button", { name: "Continue with Google" }),
      ).toHaveLength(1);
      // Email wears the same icon pill as the provider buttons.
      expect(emailSignUp.className).toBe(trialPrimary.className);
    });

    it("starts Google auth from the signup primary without queueing the practice", async () => {
      const user = userEvent.setup();
      renderWelcomeModal();
      await goToChooseScreen(user);

      await user.click(
        screen.getByRole("button", { name: "Continue with Google" }),
      );

      expect(startGoogleAuthorization).toHaveBeenCalled();
      expect(localStorage.getItem(STORAGE_KEYS.HAS_SEEN_WELCOME)).toBe("true");
      expect(useShortcutShowcaseStore.getState().isActive).toBe(false);
    });

    it("starts Google auth with the G shortcut", async () => {
      const user = userEvent.setup();
      renderWelcomeModal();
      await goToChooseScreen(user);

      await user.keyboard("g");

      expect(startGoogleAuthorization).toHaveBeenCalled();
    });

    it("renders Google as the signup primary and other providers as secondary", async () => {
      setSignInAvailability({
        google: "available",
        microsoft: "available",
        apple: "available",
      });
      const user = userEvent.setup();
      renderWelcomeModal();
      await goToChooseScreen(user);

      expect(
        screen.getByRole("button", { name: "Continue with Google" }),
      ).toHaveTextContent("Continue with Google");
      expect(
        screen.getByRole("button", { name: "Continue with Microsoft" }),
      ).toHaveTextContent("Continue with Microsoft");
      expect(
        screen.getByRole("button", { name: "Continue with Apple" }),
      ).toHaveTextContent("Continue with Apple");
      expect(
        screen.queryByText("Signs you up and connects your Google Calendar."),
      ).toBeNull();
      expect(
        screen.queryByText("Signs you up and connects your Outlook calendar."),
      ).toBeNull();
      expect(screen.queryByText("You'll pick your calendar next.")).toBeNull();
      expect(
        screen.getAllByRole("button", { name: "Continue with Microsoft" }),
      ).toHaveLength(1);
    });

    it("renders only the Google signup primary when it is the sole configured provider", async () => {
      const user = userEvent.setup();
      renderWelcomeModal();
      await goToChooseScreen(user);

      expect(
        screen.getByRole("button", { name: "Continue with Google" }),
      ).toBeTruthy();
      expect(
        screen.queryByRole("button", { name: "Continue with Microsoft" }),
      ).toBeNull();
      expect(
        screen.queryByRole("button", { name: "Continue with Apple" }),
      ).toBeNull();
    });

    it("shows Continue with email as the primary when no providers are configured", async () => {
      setSignInAvailability({});
      const user = userEvent.setup();
      renderWelcomeModal();
      await goToChooseScreen(user);

      expect(
        screen.queryByRole("button", { name: "Continue with Google" }),
      ).toBeNull();
      const emailButtons = screen.getAllByRole("button", {
        name: "Continue with email",
      });
      expect(emailButtons).toHaveLength(1);
      expect(emailButtons[0]).toHaveFocus();
    });

    it("starts Google auth from Enter on step 3", async () => {
      const user = userEvent.setup();
      renderWelcomeModal();
      await goToChooseScreen(user);

      await user.keyboard("{Enter}");

      expect(startGoogleAuthorization).toHaveBeenCalled();
    });

    it("starts Microsoft auth with the M shortcut", async () => {
      setSignInAvailability({
        google: "available",
        microsoft: "available",
      });
      const user = userEvent.setup();
      renderWelcomeModal();
      await goToChooseScreen(user);

      await user.keyboard("m");

      expect(startMicrosoftAuthorization).toHaveBeenCalled();
    });
  });

  describe("with Microsoft connect available", () => {
    beforeEach(() => {
      setProviderAvailabilityForTests("microsoft", "available", "connect");
    });

    afterEach(() => {
      cleanup();
      resetProviderAvailabilityForTests();
    });

    it("offers a Connect Microsoft button when sign-in is not available", async () => {
      const user = userEvent.setup();
      renderWelcomeModal();
      await goToChooseScreen(user);

      expect(
        screen.getByRole("heading", { name: "Let's get started" }),
      ).toBeTruthy();
      expect(
        screen.getByRole("button", { name: "Continue with Microsoft" }),
      ).toBeTruthy();
      await user.click(
        screen.getByRole("button", { name: "Continue with Microsoft" }),
      );
      expect(mockOpenModal).toHaveBeenCalledWith("signUp");
    });
  });
});
