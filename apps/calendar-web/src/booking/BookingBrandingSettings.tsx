import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type ChangeEvent, useEffect, useId, useRef, useState } from "react";
import {
  BOOKING_LOGO_DATA_URL_PATTERN,
  type BookingBranding,
  EMPTY_BOOKING_BRANDING,
} from "@core/types/booking-branding.contracts";
import { brandAccentPalette } from "@core/util/brand-color.util";
import { BookingApi } from "@web/api/booking.api";
import { BOOKING_SECONDARY_BUTTON_CLASS_NAME } from "@web/booking/booking-form.styles";
import {
  BOOKING_LOGO_ACCEPT,
  BOOKING_LOGO_READ_ERROR,
  shrinkBookingLogo,
} from "@web/booking/booking-logo.util";
import { lightColors } from "@web/common/styles/colors";

export const bookingBrandingQueryKey = ["booking", "page", "branding"] as const;

/** Shown in the picker before the host picks a color of their own. */
const PICKER_DEFAULT_COLOR = "#2563eb";
/** Color drags fire many changes; save once the host settles. */
const COLOR_SAVE_DELAY_MS = 500;

/**
 * The host's color and logo on their guest booking page. Saves on its own,
 * apart from the meeting settings form, as soon as something changes.
 */
export function BookingBrandingSettings() {
  const queryClient = useQueryClient();
  const headingId = useId();
  const colorId = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [draftColor, setDraftColor] = useState<string | null>(null);

  const query = useQuery({
    queryKey: bookingBrandingQueryKey,
    queryFn: () => BookingApi.getBranding(),
    staleTime: 30_000,
  });
  const branding = query.data ?? EMPTY_BOOKING_BRANDING;

  const mutation = useMutation({
    mutationFn: (next: BookingBranding) => BookingApi.putBranding(next),
    onSuccess: (saved) => {
      setError(null);
      queryClient.setQueryData(bookingBrandingQueryKey, saved);
    },
    onError: () => setError("Could not save your branding. Try again."),
  });
  const save = (patch: Partial<BookingBranding>) =>
    mutation.mutate({ ...branding, ...patch });

  useEffect(() => {
    if (draftColor === null || draftColor === branding.accentColor) {
      return;
    }
    const timer = window.setTimeout(
      () => mutation.mutate({ ...branding, accentColor: draftColor }),
      COLOR_SAVE_DELAY_MS,
    );
    return () => window.clearTimeout(timer);
  }, [draftColor, branding, mutation.mutate]);

  const onPickLogo = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      save({ logo: await shrinkBookingLogo(file) });
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : BOOKING_LOGO_READ_ERROR,
      );
    }
  };

  // Only ever a raster data URL, never a link or script URL.
  const logoSrc =
    branding.logo && BOOKING_LOGO_DATA_URL_PATTERN.test(branding.logo)
      ? branding.logo
      : null;
  const shownColor = draftColor ?? branding.accentColor;
  const adjusted =
    shownColor != null &&
    brandAccentPalette(shownColor, lightColors.background).adjusted;

  if (query.isPending) {
    return null;
  }

  return (
    <section
      aria-busy={mutation.isPending}
      aria-labelledby={headingId}
      className="flex flex-col gap-3 border-border border-t pt-4"
    >
      <div>
        <h3 className="font-medium text-sm text-text" id={headingId}>
          Your brand
        </h3>
        <p className="text-sm text-text-muted">
          Your color and logo on the page guests book from.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <input
          className="c-focus-ring h-8 w-12 cursor-pointer rounded border border-border bg-transparent"
          id={colorId}
          onChange={(event) => setDraftColor(event.target.value.toLowerCase())}
          type="color"
          value={shownColor ?? PICKER_DEFAULT_COLOR}
        />
        <label className="text-sm text-text" htmlFor={colorId}>
          {shownColor ? "Accent color" : "Accent color (Compass default)"}
        </label>
        {shownColor ? (
          <button
            className={BOOKING_SECONDARY_BUTTON_CLASS_NAME}
            onClick={() => {
              setDraftColor(null);
              save({ accentColor: null });
            }}
            type="button"
          >
            Use Compass colors
          </button>
        ) : null}
      </div>
      {adjusted ? (
        <p className="text-sm text-text-muted">
          Guests see a deeper shade of this color so text stays readable.
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        {logoSrc ? (
          <img
            alt="Your logo"
            className="h-12 w-auto max-w-48 rounded border border-border object-contain"
            src={logoSrc}
          />
        ) : null}
        <input
          accept={BOOKING_LOGO_ACCEPT}
          aria-label="Upload logo"
          className="sr-only"
          onChange={(event) => void onPickLogo(event)}
          ref={fileRef}
          tabIndex={-1}
          type="file"
        />
        <button
          className={BOOKING_SECONDARY_BUTTON_CLASS_NAME}
          disabled={mutation.isPending}
          onClick={() => fileRef.current?.click()}
          type="button"
        >
          {branding.logo ? "Change logo" : "Upload logo or photo"}
        </button>
        {branding.logo ? (
          <button
            className={BOOKING_SECONDARY_BUTTON_CLASS_NAME}
            disabled={mutation.isPending}
            onClick={() => save({ logo: null })}
            type="button"
          >
            Remove logo
          </button>
        ) : null}
      </div>

      {error ? (
        <p className="text-error text-sm" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
