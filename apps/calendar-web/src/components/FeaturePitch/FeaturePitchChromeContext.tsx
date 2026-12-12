import { createContext, type PropsWithChildren, useContext } from "react";
import {
  type FeaturePitchChromeInput,
  type FeaturePitchKind,
  isLowerPriorityFeaturePitchBlocked,
} from "@web/components/FeaturePitch/feature-pitch-gate.util";

type FeaturePitchGateValue = {
  chrome: FeaturePitchChromeInput;
  livePitches: Partial<Record<FeaturePitchKind, boolean>>;
};

const FeaturePitchGateContext = createContext<FeaturePitchGateValue | null>(
  null,
);

export function FeaturePitchGateProvider({
  chrome,
  livePitches,
  children,
}: PropsWithChildren<FeaturePitchGateValue>) {
  return (
    <FeaturePitchGateContext.Provider value={{ chrome, livePitches }}>
      {children}
    </FeaturePitchGateContext.Provider>
  );
}

function useFeaturePitchGateValue(): FeaturePitchGateValue | null {
  return useContext(FeaturePitchGateContext);
}

export function useFeaturePitchKindAllowed(kind: FeaturePitchKind): boolean {
  const value = useFeaturePitchGateValue();
  if (!value) return true;
  return !isLowerPriorityFeaturePitchBlocked(
    kind,
    value.chrome,
    value.livePitches,
  );
}
