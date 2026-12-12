import "@testing-library/jest-dom";
import { HotkeysProvider } from "@tanstack/react-hotkeys";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { UserApi } from "@web/api/user.api";
import { SessionContext } from "@web/auth/compass/session/session.context";
import { UserContext } from "@web/auth/compass/user/context/UserContext";
import { STORAGE_KEYS } from "@web/common/constants/storage.constants";
import { markFirstEventDone } from "@web/components/FirstEventPrompt/first-event.storage";
import {
  REFLECTION_INVITE_ACCEPT_LABEL,
  ReflectionInvite,
} from "@web/components/ReflectionInvite/ReflectionInvite";
import { markShortcutShowcaseSeen } from "@web/components/ShortcutShowcase/showcase.storage";
import {
  initialShortcutShowcaseState,
  useShortcutShowcaseStore,
} from "@web/components/ShortcutShowcase/showcase.store";
import { writeShortcutUsageProfile } from "@web/shortcuts/tips/shortcut-personalization.storage";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from "bun:test";

const undecided = { available: true, paused: false, preferences: null };

const seedEstablishedReflectionInviteUser = () => {
  markShortcutShowcaseSeen("finished");
  markFirstEventDone("completed");
  writeShortcutUsageProfile({
    version: 2,
    actions: {
      "calendar.week_nav": { invocations: 1, recentImpressions: 0 },
    },
    shortcuts: {},
  });
};

const renderInvite = () =>
  render(
    <HotkeysProvider>
      <SessionContext.Provider
        value={{ authenticated: true, setAuthenticated: () => {} }}
      >
        <UserContext.Provider value={{ userId: "user-1", isSynthetic: false }}>
          <ReflectionInvite />
        </UserContext.Provider>
      </SessionContext.Provider>
    </HotkeysProvider>,
  );

const findInvite = () =>
  screen.findByRole("complementary", { name: "Weekly reflections" });

beforeEach(() => {
  localStorage.clear();
  useShortcutShowcaseStore.setState(initialShortcutShowcaseState);
  seedEstablishedReflectionInviteUser();
});

afterEach(() => {
  // Unmount before resetting state, or the reset re-triggers the fetch.
  cleanup();
  mock.restore();
  localStorage.clear();
  useShortcutShowcaseStore.setState(initialShortcutShowcaseState);
});

describe("ReflectionInvite", () => {
  it("invites a user who has not decided yet", async () => {
    spyOn(UserApi, "getReflectionPreferences").mockResolvedValue(undecided);
    renderInvite();
    expect(await findInvite()).toBeInTheDocument();
  });

  it.each([
    [
      "already opted in",
      {
        ...undecided,
        preferences: {
          enabled: true,
          timeZone: "UTC",
          excludedCalendarIds: [],
        },
      },
    ],
    ["paused", { ...undecided, paused: true }],
    ["unavailable", { ...undecided, available: false }],
  ])("stays hidden when %s", async (_label, response) => {
    const get = spyOn(UserApi, "getReflectionPreferences").mockResolvedValue(
      response,
    );
    renderInvite();
    await waitFor(() => expect(get).toHaveBeenCalled());
    expect(
      screen.queryByRole("complementary", { name: "Weekly reflections" }),
    ).not.toBeInTheDocument();
  });

  it("stays hidden after the user dismissed it", () => {
    localStorage.setItem(STORAGE_KEYS.REFLECTION_INVITE_DISMISSED, "true");
    const get = spyOn(UserApi, "getReflectionPreferences");
    renderInvite();
    expect(get).not.toHaveBeenCalled();
  });

  it("stays hidden for a new account without week use", () => {
    localStorage.clear();
    useShortcutShowcaseStore.setState(initialShortcutShowcaseState);
    const get = spyOn(UserApi, "getReflectionPreferences");
    renderInvite();
    expect(get).not.toHaveBeenCalled();
  });

  it("waits for a later visit when onboarding was skipped this visit", () => {
    seedEstablishedReflectionInviteUser();
    markShortcutShowcaseSeen("skipped");
    useShortcutShowcaseStore.setState({ hasSeenShowcase: true });
    const get = spyOn(UserApi, "getReflectionPreferences");
    renderInvite();
    expect(get).not.toHaveBeenCalled();
  });

  it("shows after a skip from an earlier visit", async () => {
    markShortcutShowcaseSeen("skipped");
    spyOn(UserApi, "getReflectionPreferences").mockResolvedValue(undecided);
    renderInvite();
    expect(await findInvite()).toBeInTheDocument();
  });

  it("previews a sample email", async () => {
    const user = userEvent.setup();
    spyOn(UserApi, "getReflectionPreferences").mockResolvedValue(undecided);
    renderInvite();
    await findInvite();

    await user.click(screen.getByRole("button", { name: "See a sample" }));

    expect(
      screen.getByRole("article", { name: "Email message" }),
    ).toBeInTheDocument();
  });

  it("turns reflections on and does not ask again", async () => {
    const user = userEvent.setup();
    spyOn(UserApi, "getReflectionPreferences").mockResolvedValue(undecided);
    const save = spyOn(UserApi, "saveReflectionPreferences").mockResolvedValue({
      ...undecided,
      preferences: { enabled: true, timeZone: "UTC", excludedCalendarIds: [] },
    });
    renderInvite();
    await findInvite();

    await user.click(
      screen.getByRole("button", {
        name: new RegExp(REFLECTION_INVITE_ACCEPT_LABEL),
      }),
    );

    expect(save.mock.calls[0]![0]).toMatchObject({ enabled: true });
    await waitFor(() =>
      expect(
        screen.queryByRole("complementary", { name: "Weekly reflections" }),
      ).not.toBeInTheDocument(),
    );
    expect(localStorage.getItem(STORAGE_KEYS.REFLECTION_INVITE_DISMISSED)).toBe(
      "true",
    );
  });

  it("remembers a dismissal", async () => {
    const user = userEvent.setup();
    const save = spyOn(UserApi, "saveReflectionPreferences");
    spyOn(UserApi, "getReflectionPreferences").mockResolvedValue(undecided);
    renderInvite();
    await findInvite();

    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(
        screen.queryByRole("complementary", { name: "Weekly reflections" }),
      ).not.toBeInTheDocument(),
    );
    expect(localStorage.getItem(STORAGE_KEYS.REFLECTION_INVITE_DISMISSED)).toBe(
      "true",
    );
    expect(save).not.toHaveBeenCalled();
  });
});
