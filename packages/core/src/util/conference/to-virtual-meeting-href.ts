import { isVirtualMeetingUrl } from "@core/util/conference/virtual-meeting-url";
import { toHttpOrHttpsHref } from "@core/util/safe-http-url";

/** Normalized join URL for a recognized video conference host, if any. */
export function toVirtualMeetingHref(raw: string): string | undefined {
  if (!isVirtualMeetingUrl(raw)) {
    return undefined;
  }
  return toHttpOrHttpsHref(raw);
}
