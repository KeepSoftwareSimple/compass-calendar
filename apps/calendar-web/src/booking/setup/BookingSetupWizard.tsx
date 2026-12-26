import { type KeyboardEvent, type RefObject, useEffect, useRef } from "react";
import {
  type AdminPutBookingPageInput,
  type BookingDurationMinutes,
} from "@core/types/booking.contracts";
import { type Calendar } from "@core/types/calendar.contracts";
import { type CalendarId } from "@core/types/domain-primitives";
import { type SyncConnectionSummary } from "@core/types/user.types";
import { EmailConfirmationRequiredNotice } from "@web/auth/EmailConfirmationRequiredNotice";
import { BookingCalendlyImport } from "@web/booking/BookingCalendlyImport";
import { bookingSlugParseMessage } from "@web/booking/booking.util";
import { BookingSetupAddressStep } from "@web/booking/setup/BookingSetupAddressStep";
import { BookingSetupDestinationStep } from "@web/booking/setup/BookingSetupDestinationStep";
import { BookingSetupDurationStep } from "@web/booking/setup/BookingSetupDurationStep";
import { BookingSetupGoLiveStep } from "@web/booking/setup/BookingSetupGoLiveStep";
import { BookingSetupHoursStep } from "@web/booking/setup/BookingSetupHoursStep";
import {
  GUEST_ADDRESS_SENTENCE,
  GUEST_GO_LIVE_SENTENCE,
  type SetupStepId,
  setupStepDefinition,
  setupStepProgress,
  setupStepSentence,
  visibleSetupSteps,
} from "@web/booking/setup/setup-steps";
import { type GuestAddressCheckStatus } from "@web/booking/useGuestAddressAvailability";
import { BusyLabel } from "@web/components/InlineSpinner/BusyLabel";
import {
  OverlayPanelActionButton,
  OverlayPanelActions,
} from "@web/components/OverlayPanel/OverlayPanel";
import { settingsShortcutAttrs } from "@web/settings/useSettingsShortcuts";

interface BookingSetupWizardProps {
  bookingUrl: string | null;
  continueRef: RefObject<HTMLButtonElement | null>;
  destinationCalendar: Calendar | undefined;
  form: AdminPutBookingPageInput;
  isPending: boolean;
  addressCheckStatus?: GuestAddressCheckStatus;
  onAddressChange: (slug: string) => void;
  onImport?: (patch: Partial<AdminPutBookingPageInput>) => void;
  onImportApplied?: () => void;
  calendlyIntent?: boolean;
  allowCalendlyToken?: boolean;
  onBack: () => void;
  onContinue: () => void;
  onDestinationChange: (destinationCalendarId: CalendarId) => void;
  onDurationChange: (durationMinutes: BookingDurationMinutes) => void;
  onHoursChange: (
    weeklyAvailability: AdminPutBookingPageInput["weeklyAvailability"],
  ) => void;
  setupError: string | null;
  /** Show the resend-confirmation notice instead of the plain error text. */
  setupEmailConfirmationRequired?: boolean;
  setupStep: SetupStepId;
  syncConnections: SyncConnectionSummary[];
  forceAddressInvalid?: boolean;
  guestGoLive?: boolean;
  writableCalendarCount: number;
  writableCalendars: Calendar[];
}

export const GUEST_GO_LIVE_LABEL = "Publish your meeting page";
export const GUEST_GO_LIVE_FREE_NOTE =
  "One free booking link. No card required.";
const GUEST_GO_LIVE_FREE_NOTE_ID = "booking-setup-free-note";

const focusStepFirstControl = (
  stepId: SetupStepId,
  root: HTMLElement | null,
  writableCalendarCount: number,
) => {
  if (root == null) return;
  switch (stepId) {
    case "address":
      root.querySelector<HTMLElement>("#booking-address")?.focus();
      break;
    case "hours":
      root.querySelector<HTMLElement>("input, select, button")?.focus();
      break;
    case "duration":
      root.querySelector<HTMLElement>('[role="radio"][tabindex="0"]')?.focus();
      break;
    case "destination":
      if (writableCalendarCount === 0) {
        root.querySelector<HTMLElement>("button")?.focus();
        break;
      }
      root
        .querySelector<HTMLElement>("#booking-setup-destination-calendar")
        ?.focus();
      break;
    default:
      break;
  }
};

export function BookingSetupWizard({
  bookingUrl,
  continueRef,
  destinationCalendar,
  form,
  isPending,
  addressCheckStatus = "idle",
  onAddressChange,
  onImport,
  onImportApplied,
  calendlyIntent = false,
  allowCalendlyToken = false,
  onBack,
  onContinue,
  onDestinationChange,
  onDurationChange,
  onHoursChange,
  setupError,
  setupEmailConfirmationRequired = false,
  setupStep,
  syncConnections,
  forceAddressInvalid = false,
  guestGoLive = false,
  writableCalendarCount,
  writableCalendars,
}: BookingSetupWizardProps) {
  const stepBodyRef = useRef<HTMLDivElement>(null);
  const stepMeta = setupStepDefinition(setupStep);
  const stepSentence =
    setupStep === "live" && guestGoLive
      ? GUEST_GO_LIVE_SENTENCE
      : setupStep === "address" && guestGoLive
        ? GUEST_ADDRESS_SENTENCE
        : setupStepSentence(setupStep, writableCalendarCount);
  const { current, total } = setupStepProgress(
    setupStep,
    writableCalendarCount,
  );
  const isGoLive = setupStep === "live";
  const showFreeNote = isGoLive && guestGoLive;
  const isFirstStep = setupStep === visibleSetupSteps(writableCalendarCount)[0];
  const canContinue =
    !(setupStep === "destination" && writableCalendarCount === 0) && !isPending;
  const addressSlugReady =
    setupStep === "address" &&
    bookingSlugParseMessage(form.slug ?? "") == null &&
    (form.slug ?? "").length > 0;
  const continueLabel = isGoLive
    ? guestGoLive
      ? GUEST_GO_LIVE_LABEL
      : "Turn on and copy link"
    : setupStep === "address" && addressCheckStatus === "checking"
      ? "Checking address…"
      : setupStep === "address" && addressCheckStatus === "unknown"
        ? "Continue anyway"
        : addressSlugReady
          ? "Use this address"
          : "Continue";

  // addressSlugReady is intentionally omitted from deps: refocusing Continue
  // when the slug becomes valid mid-edit steals focus from the input.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see comment above
  useEffect(() => {
    if (setupStep === "address" && addressSlugReady) {
      continueRef.current?.focus();
      return;
    }
    if (setupStep === "live") {
      continueRef.current?.focus();
      return;
    }
    focusStepFirstControl(
      setupStep,
      stepBodyRef.current,
      writableCalendarCount,
    );
  }, [continueRef, setupStep, writableCalendarCount]);

  // Focus the address on an error, but do not steal focus back to Continue
  // when the visitor starts correcting that error.
  useEffect(() => {
    if (setupStep === "address" && (forceAddressInvalid || setupError)) {
      stepBodyRef.current
        ?.querySelector<HTMLElement>("#booking-address")
        ?.focus();
    }
  }, [forceAddressInvalid, setupError, setupStep]);

  useEffect(() => {
    if (
      setupStep === "address" &&
      addressCheckStatus === "unknown" &&
      document.activeElement === document.body
    ) {
      continueRef.current?.focus();
    }
  }, [addressCheckStatus, continueRef, setupStep]);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;

    if (event.key !== "Enter" || event.shiftKey || event.altKey) return;

    const isTextInput =
      target instanceof HTMLInputElement &&
      (target.type === "text" ||
        target.type === "search" ||
        target.type === "");
    const isContinueButton = target === continueRef.current;
    if (!isTextInput && !isContinueButton) return;
    if (!canContinue) return;

    event.preventDefault();
    onContinue();
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: keydown here is a wizard-scoped shortcut layer, not an interactive element in its own right
    <div className="flex flex-col gap-4" onKeyDown={handleKeyDown}>
      <p aria-live="polite" className="sr-only">
        {stepMeta.title}. Step {current} of {total}.
      </p>
      <p className="text-sm text-text-muted">
        Step {current} of {total}
      </p>
      {/* Keep sibling keys distinct so React replaces both on each step. */}
      <div
        className="c-welcome-step-in flex flex-col gap-2"
        key={`heading-${setupStep}`}
      >
        <h2 className="font-medium text-lg text-text">{stepMeta.title}</h2>
        <p className="text-sm text-text">{stepSentence}</p>
      </div>

      {setupStep === "address" && onImport ? (
        <BookingCalendlyImport
          allowToken={allowCalendlyToken}
          form={form}
          initiallyOpen={calendlyIntent}
          onChange={onImport}
          onApplied={onImportApplied}
        />
      ) : null}
      <div
        className="c-welcome-step-in"
        key={`body-${setupStep}`}
        ref={stepBodyRef}
      >
        {setupStep === "address" ? (
          <BookingSetupAddressStep
            bookingUrl={bookingUrl}
            error={setupError}
            checkWarning={
              addressCheckStatus === "unknown"
                ? "We couldn't check this address right now. You can continue; we'll check it when you publish."
                : null
            }
            forceInvalid={forceAddressInvalid}
            onChange={onAddressChange}
            slug={form.slug ?? ""}
          />
        ) : null}
        {setupStep === "hours" ? (
          <BookingSetupHoursStep
            onChange={onHoursChange}
            timeZone={form.timeZone}
            value={form.weeklyAvailability}
          />
        ) : null}
        {setupStep === "duration" ? (
          <BookingSetupDurationStep
            onChange={onDurationChange}
            value={form.durationMinutes}
          />
        ) : null}
        {setupStep === "destination" ? (
          <BookingSetupDestinationStep
            connections={syncConnections}
            destinationCalendarId={form.destinationCalendarId}
            onChange={onDestinationChange}
            writableCalendars={writableCalendars}
          />
        ) : null}
        {setupStep === "live" ? (
          <BookingSetupGoLiveStep
            bookingUrl={bookingUrl}
            destinationCalendar={destinationCalendar}
            durationMinutes={form.durationMinutes}
            guest={guestGoLive}
            slug={form.slug ?? ""}
            timeZone={form.timeZone}
            weeklyAvailability={form.weeklyAvailability}
            calendlyIntent={calendlyIntent}
            meetingTypes={form.meetingTypes}
          />
        ) : null}
      </div>

      {setupError && setupStep !== "address" ? (
        setupEmailConfirmationRequired ? (
          <EmailConfirmationRequiredNotice message={setupError} />
        ) : (
          <p className="font-medium text-sm text-text" role="alert">
            {setupError}
          </p>
        )
      ) : null}

      <OverlayPanelActions>
        {!isFirstStep ? (
          <OverlayPanelActionButton
            aria-keyshortcuts="Escape"
            onClick={onBack}
            shortcut="Esc"
            type="button"
          >
            Back
          </OverlayPanelActionButton>
        ) : null}
        <OverlayPanelActionButton
          aria-busy={isPending || undefined}
          aria-describedby={
            showFreeNote ? GUEST_GO_LIVE_FREE_NOTE_ID : undefined
          }
          aria-keyshortcuts="Meta+Enter Control+Enter"
          disabled={!canContinue}
          onClick={onContinue}
          ref={continueRef}
          shortcut={["Mod", "Enter"]}
          showShortcut
          variant="primary"
          {...settingsShortcutAttrs("save-booking")}
        >
          <BusyLabel busy={isPending}>{continueLabel}</BusyLabel>
        </OverlayPanelActionButton>
      </OverlayPanelActions>
      {showFreeNote ? (
        <p
          className="-mt-2 text-right text-sm text-text-muted"
          id={GUEST_GO_LIVE_FREE_NOTE_ID}
        >
          {GUEST_GO_LIVE_FREE_NOTE}
        </p>
      ) : null}
    </div>
  );
}
