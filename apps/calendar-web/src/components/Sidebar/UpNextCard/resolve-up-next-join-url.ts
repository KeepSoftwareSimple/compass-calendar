import { type Event } from "@core/types/event.contracts";
import { toVirtualMeetingHref } from "@core/util/conference/to-virtual-meeting-href";
import { type GridEvent } from "@web/common/types/web.event.types";
import { urlsFromDescription } from "@web/events/event-links.util";

function joinableUrl(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  return toVirtualMeetingHref(raw);
}

/** First recognized video-meeting URL embedded in a description. */
export function joinUrlFromDescription(
  description: string | undefined,
): string | undefined {
  if (!description?.trim()) return undefined;

  const seen = new Set<string>();
  for (const candidate of urlsFromDescription(description)) {
    if (seen.has(candidate)) continue;
    seen.add(candidate);
    const joinable = joinableUrl(candidate);
    if (joinable) return joinable;
  }

  return undefined;
}

/**
 * Conference links from the provider, plus description links (Zoom/Teams in a
 * Google body) that never land in the structured conference field.
 */
export function resolveUpNextJoinUrl(
  gridEvent: GridEvent | undefined,
  sourceEvent: Event | undefined,
): string | undefined {
  const fromGrid = joinableUrl(gridEvent?.conference?.url);
  if (fromGrid) return fromGrid;

  const details =
    sourceEvent?.content.kind === "details" ? sourceEvent.content : undefined;
  const fromSource = joinableUrl(details?.conference?.url);
  if (fromSource) return fromSource;

  return joinUrlFromDescription(
    details?.description ?? gridEvent?.description ?? undefined,
  );
}
