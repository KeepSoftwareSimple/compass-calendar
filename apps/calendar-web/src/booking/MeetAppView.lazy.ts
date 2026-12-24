import { lazyRouteComponent } from "@tanstack/react-router";

// Lazy: Root is router-eager on every page, including desktop home. A static
// MeetAppView import would ship the mobile meetings shell in the boot graph.
export const LazyMeetAppView = lazyRouteComponent(
  () => import("@web/booking/MeetAppView"),
  "MeetAppView",
);
