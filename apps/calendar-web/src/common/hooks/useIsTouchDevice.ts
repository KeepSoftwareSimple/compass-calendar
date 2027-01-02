import { useMemo } from "react";
import { useMediaQuery } from "@web/common/hooks/useMediaQuery";
import { isMobileOS } from "@web/common/utils/device/device.util";

/**
 * Whether the person is on a phone or another touch-first screen, where
 * keyboard hints are noise and native pickers beat typing.
 */
export function useIsTouchDevice(): boolean {
  const coarsePointer = useMediaQuery("(pointer: coarse)");
  const mobileOS = useMemo(() => isMobileOS(), []);
  return coarsePointer || mobileOS;
}
