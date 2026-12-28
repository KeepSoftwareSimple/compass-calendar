import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  ZOOM_RESULT_SEARCH_PARAM,
  ZoomResultSchema,
} from "@core/types/zoom.contracts";
import { ZoomApi } from "@web/api/zoom.api";
import { BookingFieldLabel } from "@web/booking/BookingFieldLabel";
import { BOOKING_SECONDARY_BUTTON_CLASS_NAME } from "@web/booking/booking-form.styles";
import { showStatusToast } from "@web/common/utils/toast/status-toast.util";

const ZOOM_TOAST_ID = "booking-zoom";
const ZOOM_AUTHORIZE_ORIGIN = "https://zoom.us";

/** Only ever leave for Zoom's own sign-in page. */
const zoomAuthorizeUrl = (url: string): string | null => {
  try {
    const parsed = new URL(url);
    return parsed.origin === ZOOM_AUTHORIZE_ORIGIN &&
      parsed.pathname === "/oauth/authorize"
      ? parsed.toString()
      : null;
  } catch {
    return null;
  }
};
const zoomStatusQueryKey = ["zoom", "status"] as const;

/** Reads, then drops, the flag Zoom's callback adds on the way back. */
function useZoomResultToast() {
  useEffect(() => {
    const url = new URL(window.location.href);
    const result = ZoomResultSchema.safeParse(
      url.searchParams.get(ZOOM_RESULT_SEARCH_PARAM),
    );
    if (!result.success) return;
    showStatusToast(
      ZOOM_TOAST_ID,
      result.data === "connected"
        ? "Zoom connected. New meetings get a Zoom link."
        : "Could not connect Zoom. Try again.",
    );
    url.searchParams.delete(ZOOM_RESULT_SEARCH_PARAM);
    window.history.replaceState(window.history.state, "", url.toString());
  }, []);
}

/**
 * Connect Zoom and every new booking gets its own Zoom meeting instead of the
 * calendar's video link. Hidden until the deployment has a Zoom app.
 */
export function BookingZoomField() {
  const queryClient = useQueryClient();
  const [isPending, setIsPending] = useState(false);
  const { data: status } = useQuery({
    queryKey: zoomStatusQueryKey,
    queryFn: () => ZoomApi.getStatus(),
    staleTime: 30_000,
  });
  useZoomResultToast();

  if (!status?.available) return null;

  const connect = async () => {
    setIsPending(true);
    try {
      const { url } = await ZoomApi.connect();
      const authorizeUrl = zoomAuthorizeUrl(url);
      if (!authorizeUrl) throw new Error("Unexpected Zoom sign-in URL");
      window.location.assign(authorizeUrl);
    } catch {
      showStatusToast(ZOOM_TOAST_ID, "Could not connect Zoom. Try again.");
      setIsPending(false);
    }
  };

  const disconnect = async () => {
    setIsPending(true);
    try {
      await ZoomApi.disconnect();
      await queryClient.invalidateQueries({ queryKey: zoomStatusQueryKey });
    } catch {
      showStatusToast(ZOOM_TOAST_ID, "Could not disconnect Zoom. Try again.");
    } finally {
      setIsPending(false);
    }
  };

  return (
    <div>
      <BookingFieldLabel>Zoom</BookingFieldLabel>
      {status.connected ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <p className="text-sm text-text">
            {status.email ? `Connected as ${status.email}.` : "Connected."} New
            meetings get their own Zoom link.
          </p>
          <button
            className={BOOKING_SECONDARY_BUTTON_CLASS_NAME}
            disabled={isPending}
            onClick={() => void disconnect()}
            type="button"
          >
            Disconnect Zoom
          </button>
        </div>
      ) : (
        <div className="flex flex-col items-start gap-2">
          <button
            className={BOOKING_SECONDARY_BUTTON_CLASS_NAME}
            disabled={isPending}
            onClick={() => void connect()}
            type="button"
          >
            Connect Zoom
          </button>
          <p className="text-sm text-text-muted">
            Each new meeting gets its own Zoom link instead of your calendar's
            video link.
          </p>
        </div>
      )}
    </div>
  );
}
