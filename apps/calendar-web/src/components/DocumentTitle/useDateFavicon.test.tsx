import { act, renderHook } from "@testing-library/react";
import { themeActions } from "@web/settings/theme/theme.store";
import { dateFaviconHref } from "./dateFavicon";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
} from "bun:test";

// Bun's mock.module is process-wide; flag off in afterAll so later files get
// the real router back (same pattern as useDocumentTitle.test.tsx).
const actualTanstackRouter = { ...(await import("@tanstack/react-router")) };
const dayParamsState: { dateString?: string } = {};
let isRouterMocked = true;

mock.module("@tanstack/react-router", () => ({
  ...actualTanstackRouter,
  useParams: (...args: unknown[]) =>
    isRouterMocked
      ? dayParamsState
      : (actualTanstackRouter.useParams as (...a: unknown[]) => unknown)(
          ...args,
        ),
}));

const { useDateFavicon } = await import("./useDateFavicon");

let link: HTMLLinkElement;
// The tab icon is a <head> link with no accessible role, so tests read it
// structurally.
const iconLinks = () =>
  [...document.head.getElementsByTagName("link")].filter(
    (el) => el.rel === "icon",
  );
const liveIcon = () => iconLinks()[0];
const iconHref = () => liveIcon()?.getAttribute("href");

afterAll(() => {
  isRouterMocked = false;
  themeActions.setTheme("light-beach");
});

describe("useDateFavicon", () => {
  beforeEach(() => {
    dayParamsState.dateString = undefined;
    themeActions.setTheme("light-beach");
    link = document.createElement("link");
    link.rel = "icon";
    link.href = "/favicon.ico";
    document.head.append(link);
  });

  afterEach(() => {
    for (const icon of iconLinks()) icon.remove();
  });

  it("shows the Day route's date", () => {
    dayParamsState.dateString = "2026-12-24";

    renderHook(() => useDateFavicon());

    expect(iconHref()).toBe(dateFaviconHref(24, "light-beach"));
  });

  it("follows a live theme switch", () => {
    dayParamsState.dateString = "2026-12-08";
    renderHook(() => useDateFavicon());

    act(() => themeActions.setTheme("dark-abyss"));

    expect(iconHref()).toBe(dateFaviconHref(8, "dark-abyss"));
  });

  it("restores the static favicon on unmount", () => {
    const { unmount } = renderHook(() => useDateFavicon());
    expect(iconHref()).not.toBe("/favicon.ico");

    unmount();

    expect(liveIcon()).toBe(link);
    expect(iconHref()).toBe("/favicon.ico");
  });

  // Safari ignores an href edit on the icon it already loaded, so the static
  // link must be replaced by a new element, leaving exactly one icon link.
  it("swaps in a new icon element instead of editing the static one", () => {
    renderHook(() => useDateFavicon());

    expect(liveIcon()).not.toBe(link);
    expect(link.isConnected).toBe(false);
    expect(iconLinks()).toHaveLength(1);
  });
});
