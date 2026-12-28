import { create } from "zustand";
import { devtools } from "zustand/middleware";
import {
  MAX_OFFERED_WINDOWS,
  mergeOfferedWindows,
  type OfferedWindow,
} from "@core/booking/availability-message";
import { IS_DEV } from "@web/common/constants/env.constants";

/**
 * Share availability: while `isPicking`, the week and day grids pick times to
 * offer instead of drafting events. Each round starts fresh. The last round's
 * picks stay in `restorable` so closing by accident loses nothing, and
 * `history` lets Mod+Z step back through this round's picks.
 */
export interface State_Availability {
  isPicking: boolean;
  windows: OfferedWindow[];
  history: OfferedWindow[][];
  restorable: OfferedWindow[];
  /** A copy is making its link; Copy is busy. */
  isCopying: boolean;
  /**
   * The zone the message and the link show times in, such as the guest's.
   * Null follows the calendar's zone. Each round starts on the calendar's.
   */
  shareTimeZone: string | null;
}

export const initialAvailabilityState: State_Availability = {
  isPicking: false,
  windows: [],
  history: [],
  restorable: [],
  isCopying: false,
  shareTimeZone: null,
};

export type OfferResult = "added" | "full" | "past";

export const useAvailabilityStore = create<State_Availability>()(
  devtools(() => initialAvailabilityState, {
    name: "compass/availability",
    enabled: IS_DEV,
  }),
);

export const isPickingAvailability = (): boolean =>
  useAvailabilityStore.getState().isPicking;

export const selectIsPickingAvailability = (state: State_Availability) =>
  state.isPicking;

export const selectOfferedWindows = (state: State_Availability) =>
  state.windows;

const hasStarted = (window: OfferedWindow, now: number) =>
  Date.parse(window.start) <= now;

/** Last round's picks that can still be offered. */
export const selectRestorableWindows = (
  state: State_Availability,
  now: number = Date.now(),
) => state.restorable.filter((window) => !hasStarted(window, now));

/** Ends a round: its picks become what the next round can restore. */
const closeRound = (state: State_Availability): State_Availability => ({
  ...state,
  isPicking: false,
  windows: [],
  history: [],
  restorable: state.windows.length > 0 ? state.windows : state.restorable,
  shareTimeZone: null,
});

export const selectIsCopyingAvailability = (state: State_Availability) =>
  state.isCopying;

export const selectShareTimeZone = (state: State_Availability) =>
  state.shareTimeZone;

export const setShareTimeZone = (shareTimeZone: string | null) =>
  useAvailabilityStore.setState({ shareTimeZone }, false, {
    type: "setShareTimeZone",
  });

export const setCopying = (isCopying: boolean) =>
  useAvailabilityStore.setState({ isCopying }, false, { type: "setCopying" });

export const availabilityActions = {
  /** Starts a fresh round. No-op while already picking. */
  start: () => {
    if (useAvailabilityStore.getState().isPicking) return;
    useAvailabilityStore.setState(
      (state) => ({ ...closeRound(state), isPicking: true }),
      true,
      { type: "start" },
    );
  },

  stop: () => {
    if (!useAvailabilityStore.getState().isPicking) return;
    useAvailabilityStore.setState(closeRound, true, { type: "stop" });
  },

  /** Adds a window, merging any it touches. Past times and a full share are refused. */
  add: (window: OfferedWindow, now: number = Date.now()): OfferResult => {
    if (hasStarted(window, now)) return "past";
    const { windows, history } = useAvailabilityStore.getState();
    const merged = mergeOfferedWindows([...windows, window]);
    if (merged.length > MAX_OFFERED_WINDOWS) return "full";
    useAvailabilityStore.setState(
      { windows: merged, history: [...history, windows] },
      false,
      { type: "add" },
    );
    return "added";
  },

  remove: (index: number) =>
    useAvailabilityStore.setState(
      (state) => ({
        history: [...state.history, state.windows],
        windows: state.windows.filter((_, position) => position !== index),
      }),
      false,
      { type: "remove" },
    ),

  /** Brings back last round's picks that haven't started yet. */
  restore: (now: number = Date.now()): boolean => {
    const state = useAvailabilityStore.getState();
    const restorable = selectRestorableWindows(state, now);
    if (!state.isPicking || restorable.length === 0) return false;
    useAvailabilityStore.setState(
      {
        windows: mergeOfferedWindows([...state.windows, ...restorable]),
        history: [...state.history, state.windows],
        restorable: [],
      },
      false,
      { type: "restore" },
    );
    return true;
  },

  /** Steps back one add, remove or restore. False when there's nothing to undo. */
  undo: (): boolean => {
    const { history } = useAvailabilityStore.getState();
    const previous = history.at(-1);
    if (!previous) return false;
    useAvailabilityStore.setState(
      { windows: previous, history: history.slice(0, -1) },
      false,
      { type: "undo" },
    );
    return true;
  },

  /** After a copy: the round ends, and its picks can be restored next time. */
  finish: () =>
    useAvailabilityStore.setState(closeRound, true, { type: "finish" }),
};

export function resetAvailabilityStoreForTests(): void {
  useAvailabilityStore.setState(initialAvailabilityState, true);
}
