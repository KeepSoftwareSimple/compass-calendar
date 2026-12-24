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
const iconHref = () => link.getAttribute("href");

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
    link.remove();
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

    expect(iconHref()).toBe("/favicon.ico");
  });
});
