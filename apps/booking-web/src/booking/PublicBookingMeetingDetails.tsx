import { ClockIcon } from "@phosphor-icons/react/dist/csr/Clock";
import { CurrencyCircleDollarIcon } from "@phosphor-icons/react/dist/csr/CurrencyCircleDollar";
import { MapPinIcon } from "@phosphor-icons/react/dist/csr/MapPin";
import { VideoCameraIcon } from "@phosphor-icons/react/dist/csr/VideoCamera";

interface PublicBookingMeetingDetailsProps {
  durationLabel: string;
  priceLabel?: string;
  conferenceLabel: string | null;
  location: string | null | undefined;
}

const ICON_CLASS = "shrink-0 text-text-muted";

/**
 * How long, on which video tool and where: one line each with an icon, the
 * way guests know it from other booking pages.
 */
export function PublicBookingMeetingDetails({
  durationLabel,
  priceLabel,
  conferenceLabel,
  location,
}: PublicBookingMeetingDetailsProps) {
  return (
    <ul className="flex flex-col gap-1 text-sm text-text-muted">
      <li className="flex items-center gap-2">
        <ClockIcon aria-hidden className={ICON_CLASS} size={16} />
        <span>{durationLabel}</span>
      </li>
      {priceLabel ? (
        <li className="flex items-center gap-2">
          <CurrencyCircleDollarIcon
            aria-hidden
            className={ICON_CLASS}
            size={16}
          />
          <span>Price: {priceLabel}</span>
        </li>
      ) : null}
      {conferenceLabel ? (
        <li className="flex items-center gap-2">
          <VideoCameraIcon aria-hidden className={ICON_CLASS} size={16} />
          <span>{conferenceLabel}</span>
        </li>
      ) : null}
      {location ? (
        <li className="flex items-center gap-2">
          <MapPinIcon aria-hidden className={ICON_CLASS} size={16} />
          <span>{location}</span>
        </li>
      ) : null}
    </ul>
  );
}
