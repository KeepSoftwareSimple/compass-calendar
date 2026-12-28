import { type AsyncRouteComponent } from "@tanstack/react-router";
import { isMobileOS } from "@web/common/utils/device/device.util";

/**
 * RootView renders the phone day view or Meetings on phones, never the calendar
 * outlet. Do not eagerly fetch a desktop-only child view that cannot appear.
 * Preserve the real component (including its lazy render fallback) and every
 * loader; if the outlet is rendered, the component can still load normally.
 * Device detection is shared with RootView, not based on viewport width.
 */
export function deferPhoneRoutePreload<Props>(
  component: AsyncRouteComponent<Props>,
): AsyncRouteComponent<Props> {
  const preload = component.preload;
  if (preload) {
    component.preload = () => (isMobileOS() ? undefined : preload());
  }
  return component;
}
