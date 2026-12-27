import {
  createRootRoute,
  createRoute,
  lazyRouteComponent,
  redirect,
} from "@tanstack/react-router";
import { zYearMonthDayString } from "@core/types/type.utils";
import { APPLE_AUTH_CALLBACK_PATH } from "@web/auth/apple/authorization/apple-authorization.constants";
import {
  IS_BOOKING_ENABLED,
  IS_DEV,
} from "@web/common/constants/env.constants";
import {
  DEFAULT_CALENDAR_ROUTE,
  ROOT_ROUTES,
} from "@web/common/constants/routes";
import { validateAuthSearch } from "@web/components/AuthModal/hooks/useAuthModal";
import { ShortcutsCatalogView } from "@web/components/ShortcutsPage/ShortcutsCatalogView";
import { deferPhoneRoutePreload } from "@web/routers/defer-phone-route-preload";
import {
  loadAuthenticated,
  loadDayDate,
  loadMonthDate,
  loadWeekDate,
  loadWeekEvents,
  redirectToDefaultCalendar,
  redirectToToday,
  validateDayDateParam,
  validateMonthDateParam,
  validateWeekDateParam,
} from "@web/routers/loaders";
import { validateLifeSearch } from "@web/views/Life/life-search";
import { NotFoundView } from "@web/views/NotFound/NotFound";

export const rootRoute = createRootRoute({
  component: lazyRouteComponent(
    () => import("@web/components/RootShell/AppRoot"),
    "AppRoot",
  ),
  notFoundComponent: NotFoundView,
  validateSearch: validateAuthSearch,
});

export const calendarShellRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "calendar-shell",
  component: lazyRouteComponent(
    () => import("@web/components/RootShell/RootShell"),
    "RootShell",
  ),
});

export const checkoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: ROOT_ROUTES.CHECKOUT,
  // Previously shared offer and password reset URLs still open checkout.
  beforeLoad: ({ search }) => {
    throw redirect({
      to: DEFAULT_CALENDAR_ROUTE,
      search: { ...search, checkout: 1 },
      replace: true,
    });
  },
});

export const publicShortcutsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: ROOT_ROUTES.SHORTCUTS,
  component: ShortcutsCatalogView,
});

export const lifeRoute = createRoute({
  getParentRoute: () => calendarShellRoute,
  path: ROOT_ROUTES.LIFE,
  validateSearch: validateLifeSearch,
  component: lazyRouteComponent(
    () => import("@web/views/Life/LifeView"),
    "LifeView",
  ),
});

/** Compass Meetings as its own app; /meet sends signed-in hosts here. */
export const meetingsRoute = createRoute({
  getParentRoute: () => calendarShellRoute,
  path: ROOT_ROUTES.MEETINGS,
  component: lazyRouteComponent(
    () => import("@web/booking/MeetAppView"),
    "MeetAppView",
  ),
});

export const authenticatedLayoutRoute = createRoute({
  getParentRoute: () => calendarShellRoute,
  id: "authenticated",
  beforeLoad: loadAuthenticated,
  component: lazyRouteComponent(() => import("@web/views/Root"), "RootView"),
});

export const dayRoute = createRoute({
  getParentRoute: () => authenticatedLayoutRoute,
  path: ROOT_ROUTES.DAY,
  component: lazyRouteComponent(
    () => import("@web/views/Day/view/DayView"),
    "DayView",
  ),
});

export const dayDateRoute = createRoute({
  getParentRoute: () => dayRoute,
  path: "$dateString",
  beforeLoad: validateDayDateParam,
  loader: loadDayDate,
  component: lazyRouteComponent(
    () => import("@web/views/Day/view/DayViewContent"),
    "DayViewContent",
  ),
});

export const dayIndexRoute = createRoute({
  getParentRoute: () => dayRoute,
  path: "/",
  beforeLoad: () => redirectToToday(ROOT_ROUTES.DAY_DATE),
});

export const weekRoute = createRoute({
  getParentRoute: () => authenticatedLayoutRoute,
  path: ROOT_ROUTES.WEEK,
  validateSearch: (search): { monthSelectedDay?: string } => {
    const date = zYearMonthDayString.safeParse(search.monthSelectedDay);
    return date.success ? { monthSelectedDay: date.data } : {};
  },
  loader: loadWeekEvents,
  component: deferPhoneRoutePreload(
    lazyRouteComponent(() => import("@web/views/Week/WeekView"), "WeekView"),
  ),
});

export const weekDateRoute = createRoute({
  getParentRoute: () => weekRoute,
  path: "$dateString",
  beforeLoad: validateWeekDateParam,
  loader: loadWeekDate,
});

export const weekIndexRoute = createRoute({
  getParentRoute: () => weekRoute,
  path: "/",
});

export const monthRoute = createRoute({
  getParentRoute: () => authenticatedLayoutRoute,
  path: ROOT_ROUTES.MONTH,
  // Keep the Month interaction state alive while dated child matches change.
  component: lazyRouteComponent(
    () => import("@web/views/Month/MonthView"),
    "MonthView",
  ),
});

export const monthDateRoute = createRoute({
  getParentRoute: () => monthRoute,
  path: "$dateString",
  beforeLoad: validateMonthDateParam,
  loader: loadMonthDate,
});

export const monthIndexRoute = createRoute({
  getParentRoute: () => monthRoute,
  path: "/",
  beforeLoad: () => redirectToToday(ROOT_ROUTES.MONTH_DATE),
});

export const rootIndexRoute = createRoute({
  getParentRoute: () => authenticatedLayoutRoute,
  path: "/",
  beforeLoad: redirectToDefaultCalendar,
});

export const cleanupRoute = createRoute({
  getParentRoute: () => calendarShellRoute,
  path: ROOT_ROUTES.CLEANUP,
  component: lazyRouteComponent(
    () => import("@web/views/Cleanup/Cleanup"),
    "CleanupView",
  ),
});

export const providerAuthCallbackRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: ROOT_ROUTES.PROVIDER_AUTH_CALLBACK,
  component: lazyRouteComponent(
    () => import("@web/views/ProviderAuthCallback/ProviderAuthCallback"),
    "ProviderAuthCallbackView",
  ),
});

export const appleAuthCallbackRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: APPLE_AUTH_CALLBACK_PATH,
  component: lazyRouteComponent(
    () => import("@web/views/AppleAuthCallback/AppleAuthCallback"),
    "AppleAuthCallbackView",
  ),
});

const authenticatedRoute = authenticatedLayoutRoute.addChildren([
  dayRoute.addChildren([dayDateRoute, dayIndexRoute]),
  weekRoute.addChildren([weekDateRoute, weekIndexRoute]),
  monthRoute.addChildren([monthIndexRoute, monthDateRoute]),
  rootIndexRoute,
]);

const calendarShellChildren = calendarShellRoute.addChildren([
  lifeRoute,
  ...(IS_BOOKING_ENABLED ? [meetingsRoute] : []),
  authenticatedRoute,
  ...(IS_DEV ? [cleanupRoute] : []),
]);

export const routeTree = rootRoute.addChildren([
  calendarShellChildren,
  publicShortcutsRoute,
  checkoutRoute,
  appleAuthCallbackRoute,
  providerAuthCallbackRoute,
]);
