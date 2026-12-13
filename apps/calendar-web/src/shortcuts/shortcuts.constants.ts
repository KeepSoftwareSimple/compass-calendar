import { VIEW_SHORTCUT_KEYS } from "@core/shortcuts/binding-keycaps.constants";
import { ROOT_ROUTES } from "@web/common/constants/routes";

/**
 * View navigation shortcuts mapping.
 * Single source of truth for keyboard shortcuts used to navigate between views.
 */
export const VIEW_SHORTCUTS = {
  day: { key: VIEW_SHORTCUT_KEYS.day, label: "Day", route: ROOT_ROUTES.DAY },
  week: {
    key: VIEW_SHORTCUT_KEYS.week,
    label: "Week",
    route: ROOT_ROUTES.WEEK,
  },
  month: {
    key: VIEW_SHORTCUT_KEYS.month,
    label: "Month",
    route: ROOT_ROUTES.MONTH,
  },
} as const;

export const LIFE_SHORTCUT = {
  key: VIEW_SHORTCUT_KEYS.life,
  label: "Life",
  route: ROOT_ROUTES.LIFE,
} as const;

export type ViewName = keyof typeof VIEW_SHORTCUTS | "life";
