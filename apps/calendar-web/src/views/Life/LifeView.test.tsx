import { resolveModifier } from "@tanstack/react-hotkeys";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type PropsWithChildren, type ReactNode } from "react";
import {
  createStoreWrapper,
  renderWithStore,
} from "@web/__tests__/render-with-store";
import { seedHiddenEventIds } from "@web/__tests__/utils/hidden-events-test-data";
import { pressKey } from "@web/__tests__/utils/keyboard.test.util";
import { mockModuleForFile } from "@web/__tests__/utils/mock-module.test.util";
import { UserApi } from "@web/api/user.api";
import { UserContext } from "@web/auth/compass/user/context/UserContext";
import { STORAGE_KEYS } from "@web/common/constants/storage.constants";
import { ID_ROOT } from "@web/common/constants/web.constants";
import { refreshEventRepositorySource } from "@web/events/repositories/event.repository.source.store";
import { viewActions } from "@web/events/stores/view.store";
import { pageJumpHintActions } from "@web/shortcuts/page-jump/page-jump.store";
import {
  clearAccountLifePreferences,
  writeAccountLifePreferences,
} from "@web/views/Life/life-preferences.storage";
import { LifeView } from "./LifeView";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from "bun:test";

const fixedToday = new Date(2026, 0, 1);
let originalInnerWidth: number;
let originalMatchMedia: typeof window.matchMedia;

/** Matches what the hold-Mod hint hook resolves Mod to on this platform. */
const isMac = resolveModifier("Mod") === "Meta";
const MOD_INIT: KeyboardEventInit = isMac
  ? { metaKey: true }
  : { ctrlKey: true };
const pressModDigit = (digit: string) => {
  const event = new KeyboardEvent("keydown", {
    bubbles: true,
    cancelable: true,
    code: `Digit${digit}`,
    key: digit,
    ...MOD_INIT,
  });
  document.dispatchEvent(event);
  return event;
};

if (typeof window !== "undefined") {
  originalInnerWidth = window.innerWidth;
  originalMatchMedia = window.matchMedia;
}

function renderLifeView() {
  return renderWithStore(<LifeView today={fixedToday} />);
}

async function renderLifeViewWithSidebar() {
  const result = renderLifeView();
  await waitFor(() => {
    expect(
      screen.getByRole("complementary", { name: "Sidebar" }),
    ).toBeInTheDocument();
  });
  return result;
}

const appVersionCheckStub = {
  useSharedAppVersionCheck: () => ({
    isUpdateAvailable: false,
    availableVersion: null,
    currentVersion: "test",
  }),
  AppVersionCheckProvider: ({ children }: PropsWithChildren) => children,
};
mockModuleForFile(
  "@web/components/Sidebar/SidebarActions/AppVersionCheckProvider",
  appVersionCheckStub,
  {
    useSharedAppVersionCheck: () => ({
      isUpdateAvailable: false,
      availableVersion: null,
      currentVersion: "test",
    }),
  },
);

const mockNavigate = mock();
// Bun's mock.module is process-wide and file order is non-deterministic.
// Gate every overridden hook so afterAll restores real useSearch — otherwise
// AuthModal (URL-driven via ?auth=) never opens for later files in the process.
const actualTanstackRouter = { ...(await import("@tanstack/react-router")) };
let isRouterMocked = true;
let mockedLifeSearch: Record<string, unknown> = {};

mock.module("@tanstack/react-router", () => ({
  ...actualTanstackRouter,
  Link: ({ children, to, ...props }: { children: ReactNode; to: string }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
  useNavigate: (...args: unknown[]) =>
    isRouterMocked
      ? mockNavigate
      : (actualTanstackRouter.useNavigate as (...a: unknown[]) => unknown)(
          ...args,
        ),
  useLocation: (...args: unknown[]) =>
    isRouterMocked
      ? { pathname: "/life" }
      : (actualTanstackRouter.useLocation as (...a: unknown[]) => unknown)(
          ...args,
        ),
  useSearch: (...args: unknown[]) =>
    isRouterMocked
      ? mockedLifeSearch
      : (actualTanstackRouter.useSearch as (...a: unknown[]) => unknown)(
          ...args,
        ),
}));

afterAll(() => {
  isRouterMocked = false;
});

function mockViewport(isMobile: boolean) {
  if (typeof window === "undefined") return;
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    value: isMobile ? 375 : 1024,
    writable: true,
  });
  window.matchMedia = ((query: string) =>
    ({
      matches: query.includes("min-width")
        ? !isMobile
        : isMobile && query.includes("max-width"),
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => true,
    }) as MediaQueryList) as typeof window.matchMedia;
}

function getLifespanInput() {
  return screen.getByRole<HTMLInputElement>("spinbutton", {
    name: /age of death/i,
  });
}

function getGrid(region: HTMLElement) {
  return region.querySelector("[data-total-dots]") as HTMLElement;
}

function setBirthDateInput(value: string) {
  const input = screen.getByRole("textbox", { name: "Date of birth" });
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
}

beforeEach(() => {
  mockedLifeSearch = {};
  mockNavigate.mockClear();
  localStorage.setItem(STORAGE_KEYS.SIDEBAR_OPEN, "true");
  localStorage.setItem(STORAGE_KEYS.HAS_SEEN_LIFE_VIEW_INTRO, "true");
  viewActions.setSidebarOpen(true);
  mockViewport(false);
});

afterEach(() => {
  mock.restore();
  clearAccountLifePreferences();
  localStorage.removeItem("compass.life.migrated-account");
  refreshEventRepositorySource(false);
  localStorage.removeItem(STORAGE_KEYS.LIFE_PREFERENCES);
  localStorage.removeItem(STORAGE_KEYS.HAS_SEEN_LIFE_VIEW_INTRO);
  localStorage.removeItem(STORAGE_KEYS.SIDEBAR_OPEN);
  if (typeof window !== "undefined" && originalInnerWidth !== undefined) {
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      value: originalInnerWidth,
      writable: true,
    });
    window.matchMedia = originalMatchMedia;
  }
});

describe("LifeView", () => {
  it("renders the grid immediately and preserves zoom when account settings arrive", async () => {
    const { promise, resolve } =
      Promise.withResolvers<
        Awaited<ReturnType<typeof UserApi.getLifePreferences>>
      >();
    const getSettings = spyOn(UserApi, "getLifePreferences").mockReturnValue(
      promise,
    );
    const user = userEvent.setup({ skipHover: true });
    const { rerender } = renderWithStore(
      <UserContext.Provider value={{ isLoadingProfile: true }}>
        <LifeView today={fixedToday} />
      </UserContext.Provider>,
    );

    const grid = screen.getByRole("region", { name: /life visualization/i });
    const zoomIn = screen.getByRole("button", { name: "Zoom in" });
    expect(screen.getByRole("heading", { name: "Life" })).toBeVisible();
    expect(
      screen.getByRole("status", { name: "Loading life summary" }),
    ).toBeVisible();
    expect(screen.queryByRole("dialog", { name: "Life view" })).toBeNull();
    expect(
      screen.getByRole("textbox", { name: "Date of birth" }),
    ).toBeDisabled();
    await user.click(zoomIn);
    expect(screen.getByText("200%")).toBeVisible();
    expect(zoomIn).toHaveFocus();
    expect(getSettings).not.toHaveBeenCalled();

    rerender(
      <UserContext.Provider value={{ userId: "life-view-user" }}>
        <LifeView today={fixedToday} />
      </UserContext.Provider>,
    );
    expect(
      screen.getByRole("status", { name: "Loading life summary" }),
    ).toBeVisible();

    await act(async () => {
      resolve({
        preferences: {
          birthDate: "1990-06-15",
          lifespan: 79,
          variation: "average",
        },
        revision: 1,
      });
    });

    expect(screen.getByRole("region", { name: /life visualization/i })).toBe(
      grid,
    );
    expect(screen.getByText("200%")).toBeVisible();
    expect(zoomIn).toHaveFocus();
    expect(screen.getByText("1,854 weeks lived - 45%")).toBeVisible();
    expect(
      screen.getByRole("textbox", { name: "Date of birth" }),
    ).toBeEnabled();
    expect(screen.getByRole("textbox", { name: "Date of birth" })).toHaveValue(
      "Jun 15, 1990",
    );
    expect(getSettings).toHaveBeenCalledTimes(1);
  });

  it("keeps cached weeks available when settings fail and lets the user retry", async () => {
    const userId = "life-view-user";
    const saved = {
      preferences: {
        birthDate: "1990-06-15",
        lifespan: 79,
        variation: "average" as const,
      },
      revision: 1,
    };
    writeAccountLifePreferences(userId, saved);
    const { promise, reject } = Promise.withResolvers<typeof saved>();
    const getSettings = spyOn(UserApi, "getLifePreferences")
      .mockReturnValueOnce(promise)
      .mockResolvedValue(saved);
    const user = userEvent.setup({ skipHover: true });
    renderWithStore(
      <UserContext.Provider value={{ userId }}>
        <LifeView today={fixedToday} />
      </UserContext.Provider>,
    );

    const dot = screen.getByRole("button", { name: "Year 1, Week 2" });
    await user.click(dot);
    expect(screen.getByRole("region", { name: "Week preview" })).toBeVisible();

    await act(async () => {
      reject(new Error("offline"));
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Life settings could not be loaded.",
    );
    expect(dot).toBeVisible();
    expect(screen.getByRole("region", { name: "Week preview" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() =>
      expect(
        screen.getByRole("textbox", { name: "Date of birth" }),
      ).toBeEnabled(),
    );
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("region", { name: "Week preview" })).toBeVisible();
    expect(getSettings).toHaveBeenCalledTimes(2);
  });

  it("opens an older synced week in the calendar like any other week", async () => {
    refreshEventRepositorySource(true);
    mockedLifeSearch = { age: 79, variation: "average", zoom: 1 };
    localStorage.setItem(
      STORAGE_KEYS.LIFE_PREFERENCES,
      JSON.stringify({
        birthDate: "1993-09-14",
        lifespan: 79,
        variation: "average",
      }),
    );
    const user = userEvent.setup({ skipHover: true });
    const { queryClient, wrapper } = createStoreWrapper();
    seedHiddenEventIds(queryClient, [], "remote");
    render(<LifeView today={fixedToday} />, { wrapper });
    const dot = screen.getByRole("button", {
      name: "Year 1, Week 2",
    });
    await user.click(dot);
    expect(
      screen.getByRole("region", { name: "Week events" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Open week in calendar" }),
    ).toBeInTheDocument();
    expect(dot).toHaveAttribute("aria-keyshortcuts", "Enter");
    mockNavigate.mockClear();
    await user.keyboard("{Enter}");
    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith(
        expect.objectContaining({ params: { dateString: "1993-09-19" } }),
      );
    });
  });

  it("renders the shared header, sidebar controls, grid, and zoom controls", async () => {
    await renderLifeViewWithSidebar();

    expect(screen.getByRole("heading", { name: "Life" })).toBeInTheDocument();
    // Without a birth date the intro dialog asks for one before the grid.
    expect(
      screen.getByRole("textbox", { name: "When were you born?" }),
    ).toHaveFocus();
    expect(screen.getByRole("textbox", { name: "Date of birth" })).toHaveValue(
      "",
    );
    expect(getLifespanInput().value).toBe("79");
    expect(screen.getByText("Average")).toBeInTheDocument();
    expect(
      screen.queryByText(/This is your life if you live to/),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Share" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Birth date not set")).not.toBeInTheDocument();
    const region = screen.getByRole("region", {
      name: /life visualization/i,
    });
    expect(region).toBeInTheDocument();
    expect(region.querySelector(".ring-1")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Zoom in" })).toBeEnabled();
    expect(screen.queryByText(/ctrl\+scroll|pinch/i)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Shuffle life quote" }),
    ).not.toBeInTheDocument();
  });

  it("opens the birth date picker when the field is activated", async () => {
    const user = userEvent.setup({ skipHover: true });
    await renderLifeViewWithSidebar();

    const birthDateInput = screen.getByRole("textbox", {
      name: "Date of birth",
    });
    expect(
      screen.queryByRole("button", { name: "Previous month" }),
    ).not.toBeInTheDocument();

    await user.click(birthDateInput);

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Previous month" }),
      ).toBeInTheDocument();
    });

    await user.keyboard("{Escape}");
    expect(
      screen.queryByRole("button", { name: "Previous month" }),
    ).not.toBeInTheDocument();
  });

  it("opens the year grid from the birth date caption", async () => {
    const user = userEvent.setup({ skipHover: true });
    await renderLifeViewWithSidebar();

    setBirthDateInput("2000-01-15");
    const birthDateInput = screen.getByRole("textbox", {
      name: "Date of birth",
    });
    await user.click(birthDateInput);
    await user.keyboard("{ArrowDown}");
    // The picker renders into the app portal, outside the test render container.
    const portal = document.getElementById(ID_ROOT);
    if (!portal) throw new Error("Birth date picker portal did not open");
    const picker = within(portal);
    expect(
      picker.getByRole("button", { name: "Previous month" }),
    ).toBeVisible();
    await user.click(
      picker.getByRole("button", { name: /choose month and year/i }),
    );

    expect(picker.getByText("Years 1981 to 2000")).toBeVisible();
    expect(picker.getByText("1999")).toBeVisible();
  });

  it("updates weeks lived when the birth date changes", async () => {
    await renderLifeViewWithSidebar();

    setBirthDateInput("1990-06-15");

    expect(screen.getByText("1,854 weeks lived - 45%")).toBeInTheDocument();
    expect(
      screen
        .getByRole("region", { name: /life visualization/i })
        .querySelector(".ring-1"),
    ).toBeInTheDocument();
  });

  it("counts weeks lived from the birth date", async () => {
    renderWithStore(<LifeView today={new Date(2026, 7, 12)} />);
    await waitFor(() => {
      expect(
        screen.getByRole("complementary", { name: "Sidebar" }),
      ).toBeInTheDocument();
    });

    setBirthDateInput("1993-09-14");

    expect(screen.getByText("1,717 weeks lived - 42%")).toBeInTheDocument();
  });

  it("updates the grid size when the lifespan changes", async () => {
    await renderLifeViewWithSidebar();

    const region = screen.getByRole("region", {
      name: /life visualization/i,
    });
    expect(getGrid(region).dataset.totalDots).toBe(String(79 * 52));

    fireEvent.change(getLifespanInput(), {
      target: { value: "85" },
    });

    expect(getGrid(region).dataset.totalDots).toBe(String(85 * 52));
  });

  it("persists the user's life preferences", async () => {
    await renderLifeViewWithSidebar();

    setBirthDateInput("2000-01-01");
    fireEvent.change(getLifespanInput(), {
      target: { value: "81" },
    });

    await waitFor(() => {
      expect(localStorage.getItem(STORAGE_KEYS.LIFE_PREFERENCES)).toContain(
        '"birthDate":"2000-01-01"',
      );
      expect(localStorage.getItem(STORAGE_KEYS.LIFE_PREFERENCES)).toContain(
        '"lifespan":81',
      );
    });
  });

  it("reads persisted preferences and ignores corrupt storage", async () => {
    localStorage.setItem(
      STORAGE_KEYS.LIFE_PREFERENCES,
      JSON.stringify({ birthDate: "2000-01-01", lifespan: 81 }),
    );
    const { unmount } = await renderLifeViewWithSidebar();

    expect(screen.getByRole("textbox", { name: "Date of birth" })).toHaveValue(
      "Jan 1, 2000",
    );
    expect(getLifespanInput().value).toBe("81");
    unmount();

    localStorage.setItem(STORAGE_KEYS.LIFE_PREFERENCES, "{");
    await renderLifeViewWithSidebar();

    expect(
      (
        screen.getByRole("textbox", {
          name: "Date of birth",
        }) as HTMLInputElement
      ).value,
    ).toBe("");
    expect(getLifespanInput().value).toBe("79");
  });

  it("allows the age input to be cleared before entering a new age", async () => {
    const user = userEvent.setup();
    await renderLifeViewWithSidebar();

    const ageInput = getLifespanInput();
    await user.clear(ageInput);
    expect(ageInput.value).toBe("");

    await user.type(ageInput, "88");
    expect(ageInput.value).toBe("88");
    expect(
      getGrid(screen.getByRole("region", { name: /life visualization/i })),
    ).toHaveAttribute("data-total-dots", String(88 * 52));
  });

  it("cycles life variations with arrows and resets their default ages", async () => {
    const user = userEvent.setup();
    await renderLifeViewWithSidebar();

    await user.click(
      screen.getByRole("button", { name: "Next life variation" }),
    );

    expect(screen.getByText("Long")).toBeInTheDocument();
    expect(getLifespanInput().value).toBe("100");

    await user.click(
      screen.getByRole("button", { name: "Next life variation" }),
    );
    expect(screen.getByText("Random")).toBeInTheDocument();
    const randomAge = Number(getLifespanInput().value);
    expect(randomAge).toBeGreaterThanOrEqual(1);
    expect(randomAge).toBeLessThanOrEqual(100);
  });

  it("does not shift the life variation title when Mod page-jump hints appear", async () => {
    await renderLifeViewWithSidebar();
    const title = screen.getByRole("heading", { level: 2, name: "Average" });
    const before = title.getBoundingClientRect().left;
    act(() => pageJumpHintActions.setHintsVisible(true));
    expect(title.getBoundingClientRect().left).toBe(before);
    act(() => pageJumpHintActions.setHintsVisible(false));
  });

  it("cycles life variations with J and K", async () => {
    localStorage.setItem(
      STORAGE_KEYS.LIFE_PREFERENCES,
      JSON.stringify({ birthDate: "2000-01-01", lifespan: 79 }),
    );
    await renderLifeViewWithSidebar();
    document.body.focus();

    act(() => {
      pressKey("k");
    });
    expect(screen.getByText("Long")).toBeInTheDocument();
    expect(getLifespanInput().value).toBe("100");

    act(() => {
      pressKey("j");
    });
    expect(screen.getByText("Average")).toBeInTheDocument();
    expect(getLifespanInput().value).toBe("79");
  });

  it("restores a bookmarkable Life variation", async () => {
    mockedLifeSearch = { age: 100, variation: "long" };
    await renderLifeViewWithSidebar();

    expect(screen.getByText("Long")).toBeInTheDocument();
    expect(getLifespanInput().value).toBe("100");
  });

  it("shuffles to a random Life variation", async () => {
    const user = userEvent.setup();
    await renderLifeViewWithSidebar();

    await user.click(
      screen.getByRole("button", { name: "Shuffle life variation" }),
    );

    expect(screen.getByText("Random")).toBeInTheDocument();
    const lifespan = Number(getLifespanInput().value);
    expect(lifespan).toBeGreaterThanOrEqual(1);
    expect(lifespan).toBeLessThanOrEqual(100);
  });

  it("keeps the 52-week row at the default mobile zoom", () => {
    mockViewport(true);
    renderLifeView();

    const region = screen.getByRole("region", {
      name: /life visualization/i,
    });
    const firstWeekRow = getGrid(region).querySelector(
      "div[style]",
    ) as HTMLElement;

    expect(firstWeekRow.style.gridTemplateColumns).toContain("repeat(52,");
    expect(region).toHaveClass("overflow-auto");
    expect(screen.getByRole("button", { name: "Zoom in" })).toBeEnabled();
  });

  it("lets a narrow viewport close the sidebar from inside the sidebar", async () => {
    const user = userEvent.setup();
    mockViewport(true);
    // Narrow mounts auto-collapse the sidebar; reopen as a user would.
    renderLifeView();
    act(() => {
      viewActions.setSidebarOpen(true);
    });
    const sidebar = await screen.findByRole("complementary", {
      name: "Sidebar",
    });

    const inSidebarClose = screen.getByRole("button", {
      name: "Dismiss sidebar",
    });
    expect(sidebar.contains(inSidebarClose)).toBe(true);

    await user.click(inSidebarClose);

    expect(
      screen.queryByRole("button", { name: "Dismiss sidebar" }),
    ).not.toBeInTheDocument();
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Open sidebar" }),
      ).toHaveFocus();
    });
  });

  it("shows the privacy tooltip on the date of birth label", async () => {
    const user = userEvent.setup();
    await renderLifeViewWithSidebar();

    await user.hover(screen.getByText("Date of birth"));
    expect(
      await screen.findByText("Saved to your account when signed in"),
    ).toBeInTheDocument();
  });

  it("omits Today from the view switcher on Life", async () => {
    const user = userEvent.setup();
    await renderLifeViewWithSidebar();

    await user.click(screen.getByRole("button", { name: "Life" }));

    await waitFor(() => {
      expect(screen.getByTestId("view-select-dropdown")).toBeInTheDocument();
    });

    const options = within(screen.getByTestId("view-select-dropdown"))
      .getAllByRole("option")
      .map((option) => option.textContent);
    expect(options).toEqual(["DayD", "WeekW", "MonthBetaM", "LifeL"]);
    expect(
      screen.queryByRole("option", { name: /^today/i }),
    ).not.toBeInTheDocument();
  });

  it("focuses the current week when the today shortcut is pressed", async () => {
    await renderLifeViewWithSidebar();

    setBirthDateInput("1990-06-15");
    const dateOfBirth = screen.getByRole("textbox", { name: "Date of birth" });
    fireEvent.blur(dateOfBirth);
    (dateOfBirth as HTMLElement).blur();
    document.body.focus();

    const currentWeek = screen.getByRole("button", {
      current: "date",
      name: /January 1, 2026 \| week/,
    });
    act(() => {
      pressKey("t");
    });

    expect(currentWeek).toHaveFocus();
  });

  it("moves between a saved life's current week and birthday without typing shortcut letters", async () => {
    localStorage.setItem(
      STORAGE_KEYS.LIFE_PREFERENCES,
      JSON.stringify({
        birthDate: "2001-02-03",
        lifespan: 79,
        variation: "average",
      }),
    );
    const user = userEvent.setup();
    await renderLifeViewWithSidebar();
    const currentWeek = within(
      screen.getByRole("region", { name: /^Life visualization:/ }),
    ).getByRole("button", { current: "date", name: /\| week \d+ \/ \d+$/ });
    const birthDate = screen.getByRole("textbox", { name: "Date of birth" });
    act(() => currentWeek.focus());

    await user.keyboard("i");
    await waitFor(() => expect(birthDate).toHaveFocus());
    expect(birthDate).toHaveValue("Feb 3, 2001");

    await user.keyboard("u");
    await waitFor(() => expect(currentWeek).toHaveFocus());
    expect(birthDate).toHaveValue("Feb 3, 2001");
  });

  it("jumps focus to page areas via hold-Mod digits", async () => {
    await renderLifeViewWithSidebar();

    setBirthDateInput("1990-06-15");
    const currentWeek = screen.getByRole("button", {
      current: "date",
      name: /January 1, 2026 \| week/,
    });

    const gridEvent = pressModDigit("2");
    expect(gridEvent.defaultPrevented).toBe(true);
    expect(currentWeek).toHaveFocus();

    const detailsEvent = pressModDigit("4");
    expect(detailsEvent.defaultPrevented).toBe(true);
    expect(
      screen.getByRole("textbox", { name: "Date of birth" }),
    ).toHaveFocus();
  });
});
