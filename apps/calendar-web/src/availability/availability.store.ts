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
 * offer instead of drafting events. Picks stay until they are copied, so
 * leaving the mode by accident loses nothing.
 */
export interface State_Availability {
  isPicking: boolean;
  windows: OfferedWindow[];
}

export const initialAvailabilityState: State_Availability = {
  isPicking: false,
  windows: [],
};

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

export const availabilityActions = {
  start: () =>
    useAvailabilityStore.setState({ isPicking: true }, false, {
      type: "start",
    }),

  stop: () =>
    useAvailabilityStore.setState({ isPicking: false }, false, {
      type: "stop",
    }),

  toggle: () =>
    useAvailabilityStore.setState(
      (state) => ({ isPicking: !state.isPicking }),
      false,
      { type: "toggle" },
    ),

  /** Adds a window, merging any it touches. False when the share is full. */
  add: (window: OfferedWindow): boolean => {
    const { windows } = useAvailabilityStore.getState();
    const merged = mergeOfferedWindows([...windows, window]);
    if (merged.length > MAX_OFFERED_WINDOWS) return false;
    useAvailabilityStore.setState({ windows: merged }, false, {
      type: "add",
    });
    return true;
  },

  remove: (index: number) =>
    useAvailabilityStore.setState(
      (state) => ({
        windows: state.windows.filter((_, position) => position !== index),
      }),
      false,
      { type: "remove" },
    ),

  /** After a copy: picks are spent and the grid goes back to events. */
  finish: () =>
    useAvailabilityStore.setState(initialAvailabilityState, true, {
      type: "finish",
    }),
};

export function resetAvailabilityStoreForTests(): void {
  useAvailabilityStore.setState(initialAvailabilityState, true);
}
