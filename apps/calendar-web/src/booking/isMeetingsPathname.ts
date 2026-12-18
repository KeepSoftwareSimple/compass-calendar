import { ROOT_ROUTES } from "@web/common/constants/routes";

/** True for the Meet app at `/meetings`. */
export function isMeetingsPathname(pathname: string): boolean {
  return pathname.replace(/\/+$/, "") === ROOT_ROUTES.MEETINGS;
}
