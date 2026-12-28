import { lazyRouteComponent } from "@tanstack/react-router";

// Lazy: AvailabilityPanel (and ShareTimeZonePicker) only mount while picking.
// A static import kept them in the Week view sidebar download on first paint.
export const LazyAvailabilityPanel = lazyRouteComponent(
  () => import("@web/availability/AvailabilityPanel"),
  "AvailabilityPanel",
);
