import { useMemo } from "react";
import { useMediaQuery } from "@web/common/hooks/useMediaQuery";
import { isMobileOS } from "@web/common/utils/device/device.util";

/** Same media as the `phone:` variant in index.css. */
export const PHONE_LAYOUT_QUERY = "(pointer: coarse), (max-width: 639.98px)";

/**
 * Whether the person is on a phone, a touch screen or a phone-width window,
 * where keyboard hints are noise and a native picker beats typing.
 */
export function usePhoneLayout(): boolean {
  const matches = useMediaQuery(PHONE_LAYOUT_QUERY);
  const mobileOS = useMemo(() => isMobileOS(), []);
  return matches || mobileOS;
}
