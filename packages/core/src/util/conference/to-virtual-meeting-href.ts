import { isVirtualMeetingUrl } from "@core/util/conference/virtual-meeting-url";

/** Normalized join URL for a recognized video conference host, if any. */
export function toVirtualMeetingHref(raw: string): string | undefined {
  if (!isVirtualMeetingUrl(raw)) {
    return undefined;
  }
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return undefined;
    }
    return parsed.href;
  } catch {
    return undefined;
  }
}
