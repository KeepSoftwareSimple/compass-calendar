import {
  isSearchFlagOn,
  type SearchFlag,
} from "@web/common/utils/parse/search-flag.util";

/**
 * Every "get a booking link" CTA (`/meetings?meetingSetup=1`) lands on the
 * Meet app and starts the setup wizard there, with no calendar around it. The param lives here rather than
 * beside the draft store so booking-web's guest bundle can link to it
 * without pulling the host-side draft code in.
 */
export const MEETING_SETUP_SEARCH_PARAM = "meetingSetup";

/**
 * Same-origin href the public /meet footer, landing and comparison pages use.
 * It opens /meetings, not the calendar: a visitor who came for a booking link
 * should not land in an empty week grid behind a Settings dialog.
 */
export function meetingSetupRootHref(): string {
  return `/meetings?${MEETING_SETUP_SEARCH_PARAM}=1`;
}

/**
 * Both readers of the flag go through here: the phone handoff in `RootView`
 * and the wizard entry hook. The param name then has one owner, so renaming
 * it cannot leave a reader silently matching the old spelling.
 */
export function isMeetingSetupRequested(search: {
  meetingSetup?: SearchFlag;
}): boolean {
  return isSearchFlagOn(search[MEETING_SETUP_SEARCH_PARAM]);
}
