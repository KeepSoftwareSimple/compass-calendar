import { ShareNetworkIcon } from "@phosphor-icons/react/dist/csr/ShareNetwork";
import {
  availabilityActions,
  selectIsPickingAvailability,
  useAvailabilityStore,
} from "@web/availability/availability.store";
import { startPickingAvailability } from "@web/availability/copy-availability";
import { FOOTER_ICON_BUTTON_CLASS } from "@web/components/Sidebar/SidebarActions/sidebar-footer.constants";
import { TooltipWrapper } from "@web/components/Tooltip/TooltipWrapper";
import { selectGridDraft, useDraftStore } from "@web/events/stores/draft.store";

/** Sidebar footer toggle for Share availability (Day and Week only). */
export const SidebarShareAvailabilityButton = () => {
  const isPicking = useAvailabilityStore(selectIsPickingAvailability);
  const gridDraft = useDraftStore(selectGridDraft);
  const disabled = gridDraft !== null;

  return (
    <TooltipWrapper
      description="Share availability"
      shortcut="A"
      shortcutId="other-share-availability"
      disabled={disabled}
      onClick={() =>
        isPicking
          ? availabilityActions.stop()
          : startPickingAvailability("sidebar")
      }
    >
      <button
        aria-label="Share availability"
        aria-pressed={isPicking}
        className={`${FOOTER_ICON_BUTTON_CLASS} disabled:opacity-50`}
        disabled={disabled}
        type="button"
      >
        <ShareNetworkIcon
          aria-hidden="true"
          size={16}
          weight={isPicking ? "fill" : "regular"}
        />
      </button>
    </TooltipWrapper>
  );
};
