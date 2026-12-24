import { LinkSimpleIcon } from "@phosphor-icons/react/dist/csr/LinkSimple";
import { MapPinIcon } from "@phosphor-icons/react/dist/csr/MapPin";
import { UsersIcon } from "@phosphor-icons/react/dist/csr/Users";
import { VideoCameraIcon } from "@phosphor-icons/react/dist/csr/VideoCamera";
import classNames from "classnames";
import fastDeepEqual from "fast-deep-equal/react";
import type React from "react";
import {
  type KeyboardEvent,
  memo,
  type ReactNode,
  type SetStateAction,
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { isEventFormFocusFieldVisible } from "@core/event/event-form-field-visibility";
import { APP_SHORTCUT_BINDINGS } from "@core/shortcuts/app-shortcut-bindings";
import { EVENT_FORM_TOGGLE_ALL_DAY_HOTKEY } from "@core/shortcuts/binding-keycaps.constants";
import { type EventFormFocusField } from "@core/shortcuts/event-form-focus-field";
import { KEYMAP } from "@core/shortcuts/keymap";
import { CONFERENCE_KIND_LABEL } from "@core/types/calendar.contracts";
import { type CalendarId } from "@core/types/domain-primitives";
import { type AttendeeInput } from "@core/types/event-attendance.contracts";
import dayjs from "@core/util/date/dayjs";
import { parseBookingEventLinks } from "@web/booking/booking-event-links";
import { useCalendarsQuery } from "@web/calendars/calendar.query";
import { useCalendarLookup } from "@web/calendars/useCalendarLookup";
import { useDefaultTargetCalendar } from "@web/calendars/useDefaultTargetCalendar";
import {
  ENV_WEB,
  IS_EVENT_SIDEBAR_STAGING_UX,
} from "@web/common/constants/env.constants";
import { ID_EVENT_FORM } from "@web/common/constants/web.constants";
import { useEventPalette } from "@web/common/styles/theme.util";
import { Categories_Event } from "@web/common/types/web.event.types";
import { openExternalUrl } from "@web/common/utils/browser/open-external-url.util";
import {
  getTimeOptionByValue,
  mapToBackend,
  tryMapToBackend,
} from "@web/common/utils/datetime/web.date.util";
import { getVisibleGridStartMinute } from "@web/common/utils/draft/draft.util";
import {
  focusEventFormField,
  isComboboxInteraction,
  isEditableKeyboardTarget,
  shouldDeferEnterToTarget,
} from "@web/common/utils/form/form.util";
import { showErrorToast } from "@web/common/utils/toast/error-toast.util";
import { showStatusToast } from "@web/common/utils/toast/status-toast.util";
import { DescriptionEditor } from "@web/components/DescriptionEditor/DescriptionEditor";
import {
  Focusable,
  INPUT_RESET_CLASSNAME,
} from "@web/components/Focusable/Focusable";
import { Switch } from "@web/components/Switch/Switch";
import {
  attendeeStatusByEmail,
  formatAttendeeRsvpTally,
  statusForEmail,
} from "@web/events/attendee-rsvp";
import { type GridEventDraft } from "@web/events/event-draft.types";
import {
  calendarFromDraft,
  eventFormFieldVisibilityInputFromDraft,
  visibleFormFieldDigitRows,
} from "@web/events/event-form-field-visibility.util";
import {
  appendLinkToDescription,
  getEventLinks,
} from "@web/events/event-links.util";
import {
  gridDraftGuestsChanged,
  patchGridDraftFields,
  replaceGridDraftSchedule,
  scheduleDatesFromDraft,
} from "@web/events/grid-event-draft.adapter";
import { BUSY_EVENT_TITLE } from "@web/events/queries/event.view-model";
import { useEventById } from "@web/events/queries/useEventById";
import { FormDigitHintOverlay } from "@web/shortcuts/form-digit-jump/FormDigitHintOverlay";
import { useFormDigitJumpShortcut } from "@web/shortcuts/form-digit-jump/useFormDigitJumpShortcut";
import { usePointerFormFieldDigitTeach } from "@web/shortcuts/form-digit-jump/usePointerFormFieldDigitTeach";
import { normalizedKeyboardKey } from "@web/shortcuts/is-bare-letter-key";
import { isModKeyHeld } from "@web/shortcuts/keyboard-modifiers.util";
import { useEventFormFocusStore } from "@web/shortcuts/tips/event-form-focus.store";
import { shortcutHintProgressActions } from "@web/shortcuts/tips/shortcut-tips.progress.store";
import { useAppShortcut } from "@web/shortcuts/useAppShortcut";
import { inEffectiveTimeZone } from "@web/timezone/in-time-zone";
import { AttendeeField } from "@web/views/Forms/EventForm/AttendeeField/AttendeeField";
import { EnableContactSuggestionsNudge } from "@web/views/Forms/EventForm/AttendeeField/EnableContactSuggestionsNudge";
import { useContactSuggestions } from "@web/views/Forms/EventForm/AttendeeField/useContactSuggestions";
import { CalendarSelect } from "@web/views/Forms/EventForm/CalendarSelect/CalendarSelect";
import { copyMeetingLinkUrl } from "@web/views/Forms/EventForm/conference-link.util";
import { DateControlsSection } from "@web/views/Forms/EventForm/DateControlsSection/DateControlsSection/DateControlsSection";
import { timedOutputTimeZoneForDraft } from "@web/views/Forms/EventForm/DateControlsSection/DateTimeSection/event-form-schedule-timezone.util";
import {
  getFormDates,
  getFormDatesForTimedInstants,
} from "@web/views/Forms/EventForm/DateControlsSection/DateTimeSection/form.datetime.util";
import { commitFocusedTimePickerDraft } from "@web/views/Forms/EventForm/DateControlsSection/DateTimeSection/TimePicker/timePickerCommitDraft";
import { useOpenSide } from "@web/views/Forms/EventForm/DateControlsSection/DateTimeSection/useOpenSide";
import { RecurrenceSection } from "@web/views/Forms/EventForm/DateControlsSection/RecurrenceSection/RecurrenceSection";
import { DiscardUnsavedChangesDialog } from "@web/views/Forms/EventForm/DiscardUnsavedChangesDialog";
import { EventColorPicker } from "@web/views/Forms/EventForm/EventColorPicker/EventColorPicker";
import {
  EVENT_FORM_CONFERENCE_ID,
  EventDetailsSection,
} from "@web/views/Forms/EventForm/EventDetailsSection";
import { EventLinksField } from "@web/views/Forms/EventForm/EventLinksField";
import { eventFormCmdActions } from "@web/views/Forms/EventForm/event-form-cmd.store";
import {
  CALENDAR_ERROR_FIELDS,
  controlIdForFieldError,
  EVENT_FORM_ATTENDEES_ID,
  EVENT_FORM_CALENDAR_ID,
  EVENT_FORM_COLOR_ID,
  EVENT_FORM_DESCRIPTION_ID,
  EVENT_FORM_LOCATION_ID,
  EVENT_FORM_PLAIN_HOTKEY_OPTIONS,
  EVENT_FORM_RECURRENCE_ID,
  EVENT_FORM_RSVP_ID,
  EVENT_FORM_SCHEDULE_ID,
  EVENT_FORM_TITLE_ID,
  eventFormErrorId,
  FIELD_CONTROL_FOCUS_ORDER,
  mapsUrlForLocation,
  RECURRENCE_ERROR_FIELDS,
  resolveEventFormFieldError,
  SCHEDULE_ERROR_FIELDS,
  TITLE_ERROR_FIELDS,
} from "@web/views/Forms/EventForm/event-form-field-controls.util";
import {
  FormActionsRow,
  type FormActionsRowHandle,
} from "@web/views/Forms/EventForm/FormActionsRow";
import {
  FORM_CARD_FIELD_INPUT_CLASSNAME,
  FormCardIconRow,
} from "@web/views/Forms/EventForm/FormCardIconRow";
import { LocationField } from "@web/views/Forms/EventForm/LocationField/LocationField";
import { ProviderManagedFieldShield } from "@web/views/Forms/EventForm/ProviderManagedFieldShield";
import {
  providerManagedRecurrenceToast,
  providerManagedScheduleNote,
  providerManagedScheduleToast,
} from "@web/views/Forms/EventForm/provider-managed-field.util";
import { setEventFormProviderManagedFocusGuard } from "@web/views/Forms/EventForm/provider-managed-focus-guard";
import { RsvpControl } from "@web/views/Forms/EventForm/RsvpControl";
import { SaveSection } from "@web/views/Forms/EventForm/SaveSection/SaveSection";
import {
  type GridEventFormProps,
  type OnEventFormScheduleChange,
} from "@web/views/Forms/EventForm/types";
import { EventFormShell } from "@web/views/Forms/EventFormShell";
import { useEscapeToCloseForm } from "@web/views/Forms/hooks/useEscapeToCloseForm";

/**
 * Subtle raised surface grouping related fields on the sidebar's translucent
 * panel background — same recipe as CommandPalette rows / c-button-secondary.
 */
const FormCard = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-col gap-2.5 rounded-md bg-surface-overlay p-3">
    {children}
  </div>
);

const handleEventFormDelete = ({
  isDraft,
  onClose,
  onDelete,
}: {
  isDraft: boolean;
  onClose: () => void;
  onDelete: () => void;
}) => {
  if (isDraft) {
    onClose();
    return;
  }

  onDelete();
};

const DEFAULT_TIMED_START_HOUR = 9; // fallback when the grid can't be measured

// Mod chords the grid owns. The form swallows them while it has focus so the
// browser or the OS cannot act on one first; the app shortcut still runs.
// `<` is only reachable as Shift+comma, so it belongs in the shift-agnostic
// list rather than the Mod+Shift one.
const MOD_CHORDS_IGNORED_BY_FORM = ["<", "d", "Enter"];
const MOD_SHIFT_CHORDS_IGNORED_BY_FORM = ["x", "e", "l"];

export const EventForm: React.FC<GridEventFormProps> = memo(
  ({
    draft,
    fieldErrors,
    onClose: _onClose,
    onDelete,
    onSubmit,
    onDuplicate,
    setDraft,
    isDraft,
    isExistingEvent,
    ...props
  }) => {
    // An occurrence's own recurrence pointer carries no rule (only the
    // series base does — see grid-event-draft.adapter.ts), so resolve the
    // base from the cache and thread its rules through RecurrenceSection.
    const seriesBase = useEventById(
      draft.kind === "edit" && draft.source.recurrence.kind === "occurrence"
        ? draft.source.recurrence.seriesId
        : undefined,
    );
    const seriesRules =
      seriesBase?.recurrence.kind === "series"
        ? seriesBase.recurrence.rules
        : undefined;

    const { title, description, location, color } = draft.values;
    const { base: eventColor } = useEventPalette(color ?? undefined);
    const category =
      draft.values.schedule.kind === "allDay"
        ? Categories_Event.ALLDAY
        : Categories_Event.TIMED;
    // A6: an existing event's calendar is display-only here, never a move
    // control - draft.source.calendarId is the only calendar an edit draft
    // can show.
    const calendarLookup = useCalendarLookup();
    const originalCalendarName =
      draft.kind === "edit"
        ? (calendarLookup.get(draft.source.calendarId)?.name ??
          "Unknown calendar")
        : null;
    // Read-only, provider-sourced fields live on the source event's content,
    // never on draft.values (EditableContentSchema doesn't carry them) - a
    // create draft has no source event, and a busy source carries none of
    // this either.
    const sourceDetails =
      draft.kind === "edit" && draft.source.content.kind === "details"
        ? draft.source.content
        : undefined;
    const bookingLinks = sourceDetails
      ? parseBookingEventLinks(sourceDetails.description)
      : null;
    const bookingGuestDisplayName = (() => {
      const guest = sourceDetails?.attendees?.[0];
      if (!guest) return "Guest";
      return guest.displayName?.trim() || guest.email;
    })();
    const formActionsRef = useRef<FormActionsRowHandle>(null);
    // Cache-backed view of the same source event (WP-08): an optimistic RSVP
    // patches the query cache, and reading it live here is what makes the
    // user's own status dot (and the segmented control's selection) update
    // immediately — draft.source is a snapshot and never re-renders. Other
    // attendees' RSVP changes arriving via SSE update through this same
    // read. Falls back to the snapshot while the event is not cached.
    const liveSource = useEventById(
      draft.kind === "edit" ? draft.source.id : undefined,
    );
    const rsvpSource =
      draft.kind === "edit" ? (liveSource ?? draft.source) : null;
    const liveDetails =
      rsvpSource?.content.kind === "details" ? rsvpSource.content : undefined;
    // Attendee-editor gate (WP-04): guests are editable everywhere the whole
    // write path can deliver them — a writable calendar that can invite and an
    // event the user organizes. Repeating events included: sync refuses
    // per-occurrence guest replacements, so a guest change on any instance
    // is saved series-wide (resolveRecurrenceScopeDecision widens the whole
    // save to "all"), and the field says so.
    const { data: allCalendars } = useCalendarsQuery();
    const defaultTargetCalendar = useDefaultTargetCalendar(allCalendars ?? []);
    const attendeeCalendar = calendarFromDraft(
      draft,
      calendarLookup,
      defaultTargetCalendar,
    );
    const scheduleManagedToast = providerManagedScheduleToast(attendeeCalendar);
    const recurrenceManagedToast =
      providerManagedRecurrenceToast(attendeeCalendar);
    const fieldVisibilityInput = useMemo(
      () =>
        eventFormFieldVisibilityInputFromDraft(
          draft,
          calendarLookup,
          defaultTargetCalendar,
        ),
      [calendarLookup, defaultTargetCalendar, draft],
    );
    // Only an "edit" draft can be read-only. isBusy comes off the source
    // event's real content, not draft.values.title ("Busy" is display-only).
    const isBusy = fieldVisibilityInput.isBusyContent;
    const isReadOnly = fieldVisibilityInput.isReadOnly;
    const isScheduleLocked = fieldVisibilityInput.isScheduleLocked;
    const showProviderManagedStagingUx =
      IS_EVENT_SIDEBAR_STAGING_UX && isScheduleLocked;
    const displayTitle = isBusy ? BUSY_EVENT_TITLE : title;
    // Title edits sync into the draft store on every keystroke so the grid chip
    // stays live. A controlled value falls behind when deferred store updates
    // re-render the grid under fast typing, so the field stays uncontrolled
    // while editable and only mirrors `displayTitle` when it is not focused.
    const titleInputRef = useRef<HTMLInputElement>(null);
    const [locationInputValue, setLocationInputValue] = useState(
      location ?? "",
    );
    // Links are the provider's meeting link plus any URL in the location or
    // description, so they sync both ways with no new provider field.
    const eventLinks = getEventLinks({
      conference: (liveDetails ?? sourceDetails)?.conference,
      location: locationInputValue,
      description,
    });
    const meetingLinkUrl = eventLinks[0]?.url ?? null;
    // Bumped when "Add link" writes into the description, so the editor
    // reloads with the new line.
    const [descriptionRevision, setDescriptionRevision] = useState(0);
    const showBookingFormActions = !isReadOnly && bookingLinks !== null;
    const formDigitRows = useMemo(
      () => visibleFormFieldDigitRows(fieldVisibilityInput),
      [fieldVisibilityInput],
    );
    const isFieldJumpVisible = useCallback(
      (field: EventFormFocusField) =>
        isEventFormFocusFieldVisible(field, fieldVisibilityInput),
      [fieldVisibilityInput],
    );
    const showAttendeeEditor = isFieldJumpVisible("attendees");
    const conferenceKind = fieldVisibilityInput.creatableConferenceKind ?? null;
    const showCreateConferenceSwitch =
      conferenceKind !== null && draft.kind === "create";
    const guestEditIsSeriesWide =
      draft.kind === "edit" && draft.source.recurrence.kind !== "single";
    // Exactly the saves that end in the "Apply to series?" toast: an
    // occurrence edit that keeps its repeat rule and leaves guests alone
    // (a repeat change or guest change already widens the save).
    const canSaveThisEventOnly =
      draft.kind === "edit" &&
      draft.source.recurrence.kind === "occurrence" &&
      draft.values.recurrence.kind === "preserve" &&
      !gridDraftGuestsChanged(draft);
    const rsvpAccountEmail = fieldVisibilityInput.calendarAccountEmail;
    const showRsvpControl = isFieldJumpVisible("rsvp");
    // Guest suggestions: past guests from every account, plus contacts from
    // accounts that granted them. When a search finds nobody and an account
    // could still add contacts, the listbox footer offers that account.
    const {
      suggestionSource: contactSuggestionSource,
      contactsOfferConnection,
    } = useContactSuggestions();
    // Untouched drafts show the source event's guests as chips; a touched
    // draft owns its membership in values.attendees (present = replace).
    const attendeeChips: readonly AttendeeInput[] =
      draft.values.attendees ??
      (sourceDetails?.attendees ?? []).map(({ email, displayName }) => ({
        email,
        displayName,
      }));
    const attendeeRsvpByEmail = attendeeStatusByEmail(
      liveDetails?.attendees ?? sourceDetails?.attendees,
    );
    const attendeeChipTally =
      attendeeChips.length === 0
        ? null
        : formatAttendeeRsvpTally(
            attendeeChips.map((chip) =>
              statusForEmail(attendeeRsvpByEmail, chip.email),
            ),
          );
    const latestDraftRef = useRef(draft);
    const { startDate: eventStartDate, endDate: eventEndDate } =
      scheduleDatesFromDraft(draft);
    const formDates =
      draft.values.schedule.kind === "timed"
        ? getFormDatesForTimedInstants(
            draft.values.schedule.start,
            draft.values.schedule.end,
          )
        : getFormDates(eventStartDate, eventEndDate);
    const selectedStartDate = formDates.startDate;
    const selectedEndDate = formDates.endDate;
    const displayEndDate = dayjs(formDates.displayEndDate).toDate();
    const { startTime, endTime } = formDates;

    /********
     * State
     ********/
    const datePickers = useOpenSide();

    const contentDraftSyncFrameRef = useRef<number | null>(null);

    const pushDraftToStore = useCallback(
      (nextDraft: GridEventDraft | null, urgent = false) => {
        if (nextDraft) {
          latestDraftRef.current = nextDraft;
        }
        const pushDraft = () => setDraft(nextDraft);
        if (urgent) {
          pushDraft();
          return;
        }
        startTransition(pushDraft);
      },
      [setDraft],
    );

    const flushContentDraftSync = useCallback(() => {
      if (contentDraftSyncFrameRef.current !== null) {
        cancelAnimationFrame(contentDraftSyncFrameRef.current);
        contentDraftSyncFrameRef.current = null;
      }
      const current = latestDraftRef.current;
      const input = titleInputRef.current;
      // A deferred store update can echo an older title while the input
      // still holds the full edit. Flush the visible title before saving.
      const nextDraft =
        input && !isBusy && !isReadOnly && input.value !== current.values.title
          ? patchGridDraftFields(current, { title: input.value })
          : current;
      pushDraftToStore(nextDraft, true);
    }, [isBusy, isReadOnly, pushDraftToStore]);

    const setLatestDraft = useCallback(
      (nextDraft: SetStateAction<GridEventDraft | null>, urgent = false) => {
        const resolvedDraft =
          typeof nextDraft === "function"
            ? nextDraft(latestDraftRef.current)
            : nextDraft;
        pushDraftToStore(resolvedDraft, urgent);
      },
      [pushDraftToStore],
    );

    // Only a "create" draft (new or duplicate) can target a calendar; an
    // "edit" draft's calendar is fixed (A6) and CalendarSelect isn't shown
    // for it.
    const onSelectCalendar = useCallback(
      (calendarId: CalendarId) => {
        setLatestDraft((current) => {
          if (current?.kind !== "create") return current;
          return { ...current, values: { ...current.values, calendarId } };
        });
      },
      [setLatestDraft],
    );

    // Create-only like onSelectCalendar: the switch never renders on an edit.
    const onCreateConferenceChange = useCallback(
      (createConference: boolean) => {
        setLatestDraft((current) => {
          if (current?.kind !== "create") return current;
          return {
            ...current,
            values: { ...current.values, createConference },
          };
        });
      },
      [setLatestDraft],
    );

    const patchDraftFields = useCallback(
      (
        patch: Partial<
          Pick<
            GridEventDraft["values"],
            "title" | "description" | "location" | "color" | "attendees"
          >
        >,
        options?: { urgent?: boolean },
      ) => {
        const current = latestDraftRef.current;
        if (!current) return;
        latestDraftRef.current = patchGridDraftFields(current, patch);
        if (contentDraftSyncFrameRef.current !== null) {
          cancelAnimationFrame(contentDraftSyncFrameRef.current);
          contentDraftSyncFrameRef.current = null;
        }
        if (options?.urgent) {
          pushDraftToStore(latestDraftRef.current, true);
          return;
        }
        contentDraftSyncFrameRef.current = requestAnimationFrame(() => {
          contentDraftSyncFrameRef.current = null;
          pushDraftToStore(latestDraftRef.current);
        });
      },
      [pushDraftToStore],
    );

    const onScheduleChange: OnEventFormScheduleChange = useCallback(
      (schedule) => {
        setLatestDraft((current) => {
          if (!current) return current;
          return replaceGridDraftSchedule(current, schedule);
        }, true);
      },
      [setLatestDraft],
    );

    useEffect(() => {
      latestDraftRef.current = draft;
    }, [draft]);

    useEffect(() => {
      if (isBusy) return;
      const titleInput = titleInputRef.current;
      if (!titleInput || document.activeElement === titleInput) return;
      titleInput.value = displayTitle;
    }, [displayTitle, isBusy]);

    useEffect(() => {
      if (!showProviderManagedStagingUx) {
        setEventFormProviderManagedFocusGuard(null);
        return;
      }

      const toastForField = (field: EventFormFocusField) => {
        if (field === "start" || field === "end") {
          showStatusToast("provider-managed-schedule", scheduleManagedToast);
          return false;
        }
        if (field === "recurrence") {
          showStatusToast(
            "provider-managed-recurrence",
            recurrenceManagedToast,
          );
          return false;
        }
        return true;
      };

      setEventFormProviderManagedFocusGuard(toastForField);
      return () => {
        setEventFormProviderManagedFocusGuard(null);
      };
    }, [
      showProviderManagedStagingUx,
      scheduleManagedToast,
      recurrenceManagedToast,
    ]);

    /***********
     * Handlers
     **********/
    const onChangeTitle = (e: React.ChangeEvent<HTMLInputElement>) => {
      patchDraftFields({ title: e.target.value });
    };

    const onChangeLocation = (nextLocation: string) => {
      setLocationInputValue(nextLocation);
      patchDraftFields({ location: nextLocation });
    };

    const onClose = useCallback(() => {
      // Defer past the current event turn so menu/Escape handlers finish
      // before the form unmounts — without an arbitrary delay.
      queueMicrotask(_onClose);
    }, [_onClose]);

    const onDeleteEvent = useCallback(() => {
      handleEventFormDelete({ isDraft, onClose, onDelete });
    }, [isDraft, onClose, onDelete]);

    const onDuplicateEvent = useCallback(() => {
      onDuplicate?.(draft);
      onClose();
    }, [onDuplicate, onClose, draft]);

    const handleIgnoredKeys = (e: KeyboardEvent) => {
      // Ignores certain keys and key combinations to prevent default behavior.
      // Allows some of them to be used as hotkeys

      if (e.key === "Backspace" || e.key === "Delete") {
        e.stopPropagation();
      }

      if (!isModKeyHeld(e)) return;
      const key = normalizedKeyboardKey(e);
      if (MOD_CHORDS_IGNORED_BY_FORM.includes(key)) {
        e.preventDefault();
        return;
      }
      if (e.shiftKey && MOD_SHIFT_CHORDS_IGNORED_BY_FORM.includes(key)) {
        e.preventDefault();
      }
    };

    const onSubmitForm = (
      invocationMethod: "keyboard" | "click" = "keyboard",
      scopeAsk?: "skip",
    ) => {
      flushContentDraftSync();
      // Belt for the read-only gate above: the Save button doesn't render,
      // but Enter/Mod+Enter shortcuts below call this directly regardless
      // of what's on screen, so the block has to live here too (packet 08
      // step 8).
      if (isReadOnly) return;

      const draftToSubmit = latestDraftRef.current;
      const isAllDay = draftToSubmit.values.schedule.kind === "allDay";
      const submitScheduleDates = scheduleDatesFromDraft(draftToSubmit);
      const submitSchedule = draftToSubmit.values.schedule;
      const submitFormDates =
        submitSchedule.kind === "timed"
          ? getFormDatesForTimedInstants(
              submitSchedule.start,
              submitSchedule.end,
            )
          : getFormDates(
              submitScheduleDates.startDate,
              submitScheduleDates.endDate,
            );
      const selectedDateTimes = {
        startDate: submitFormDates.startDate,
        startTime: submitFormDates.startTime,
        endDate: submitFormDates.endDate,
        endTime: submitFormDates.endTime,
        isAllDay,
      };

      const mapped = tryMapToBackend(
        selectedDateTimes,
        timedOutputTimeZoneForDraft(draftToSubmit),
      );
      if (!mapped.ok) {
        showErrorToast(
          "uff-dah, looks like you got the start & end times mixed up",
        );
        return;
      }
      const schedule = mapped.schedule;
      const start = dayjs(schedule.start).toDate();
      const end = dayjs(schedule.end).toDate();

      if (dayjs(start).isAfter(dayjs(end))) {
        showErrorToast(
          "uff-dah, looks like you got the start & end times mixed up",
        );
        return;
      }

      const withSchedule = replaceGridDraftSchedule(
        draftToSubmit,
        schedule.kind === "allDay"
          ? { kind: "allDay", start, end }
          : { kind: "timed", start, end, timeZone: schedule.timeZone },
      );

      shortcutHintProgressActions.demonstrate("save-draft", invocationMethod);
      onSubmit(withSchedule, scopeAsk);
    };

    const onToggleAllDay = (isAllDay: boolean) => {
      const currentDraft = latestDraftRef.current;
      const isCurrentlyAllDay = currentDraft.values.schedule.kind === "allDay";

      if (isAllDay === isCurrentlyAllDay) return;

      if (isAllDay) {
        const endsAtMidnight = dayjs(currentDraft.values.schedule.end).isSame(
          dayjs(currentDraft.values.schedule.end).startOf("day"),
        );
        const schedule = mapToBackend({
          startDate: selectedStartDate,
          startTime,
          endDate: endsAtMidnight
            ? selectedEndDate
            : dayjs(selectedEndDate).add(1, "day").toDate(),
          endTime,
          isAllDay: true,
        });

        if (schedule.kind !== "allDay") return;

        onScheduleChange({
          kind: "allDay",
          start: dayjs(schedule.start).toDate(),
          end: dayjs(schedule.end).toDate(),
        });
        return;
      }

      const startMinute =
        getVisibleGridStartMinute() ?? DEFAULT_TIMED_START_HOUR * 60;
      const timedStart = inEffectiveTimeZone(selectedStartDate)
        .startOf("day")
        .add(startMinute, "minute");
      const timedEnd = timedStart.add(1, "hour");
      const nextStartTime = getTimeOptionByValue(timedStart);
      const nextEndTime = getTimeOptionByValue(timedEnd);
      const schedule = mapToBackend({
        startDate: timedStart.toDate(),
        startTime: nextStartTime,
        endDate: timedEnd.toDate(),
        endTime: nextEndTime,
        isAllDay: false,
      });

      if (schedule.kind !== "timed") return;

      onScheduleChange({
        kind: "timed",
        start: dayjs(schedule.start).toDate(),
        end: dayjs(schedule.end).toDate(),
        timeZone: schedule.timeZone,
      });
    };

    const scheduleStart =
      draft.values.schedule.kind === "timed"
        ? dayjs(draft.values.schedule.start).toDate()
        : selectedStartDate;
    const scheduleEnd =
      draft.values.schedule.kind === "timed"
        ? dayjs(draft.values.schedule.end).toDate()
        : selectedEndDate;

    const dateTimeSectionProps = {
      datePickers,
      displayEndDate,
      draft,
      endTime,
      onScheduleChange,
      scheduleEnd,
      scheduleStart,
      selectedEndDate,
      selectedStartDate,
      startTime,
    };

    const recurrenceSectionProps = {
      draft,
      setDraft: setLatestDraft,
      seriesRules,
    };

    useAppShortcut(
      "Delete",
      (keyboardEvent) => {
        if (isEditableKeyboardTarget(keyboardEvent)) {
          return;
        }

        // FormActionsRow hides Delete for read-only drafts, but the
        // keyboard shortcut still fires.
        if (isReadOnly) {
          return;
        }

        keyboardEvent.preventDefault();
        keyboardEvent.stopPropagation();
        onDeleteEvent();
      },
      EVENT_FORM_PLAIN_HOTKEY_OPTIONS,
    );

    // preventDefault/stopPropagation stay off until we actually submit:
    // TanStack applies those before the callback, so an early return for
    // TipTap/buttons would otherwise swallow native Enter (newline / click).
    useAppShortcut(
      KEYMAP.saveDraft.hotkey,
      (keyboardEvent) => {
        if (isDraft) {
          return;
        }

        if (isComboboxInteraction(keyboardEvent)) {
          return;
        }

        if (shouldDeferEnterToTarget(keyboardEvent)) {
          return;
        }

        keyboardEvent.preventDefault();
        keyboardEvent.stopPropagation();
        onSubmitForm();
      },
      {
        ...EVENT_FORM_PLAIN_HOTKEY_OPTIONS,
        preventDefault: false,
        stopPropagation: false,
      },
    );

    // Same handler the Duplicate action button uses, so the key and the
    // button cannot drift on whether the form closes afterwards.
    useAppShortcut(
      "Mod+D",
      (keyboardEvent) => {
        keyboardEvent.preventDefault();
        keyboardEvent.stopPropagation();
        onDuplicateEvent();
      },
      EVENT_FORM_PLAIN_HOTKEY_OPTIONS,
    );

    useAppShortcut(
      "Mod+Shift+X",
      (keyboardEvent) => {
        if (!showBookingFormActions) return;
        keyboardEvent.preventDefault();
        keyboardEvent.stopPropagation();
        formActionsRef.current?.triggerCancelShortcut();
      },
      {
        ...EVENT_FORM_PLAIN_HOTKEY_OPTIONS,
        shortcutId: "edit-cancel-meeting",
      },
    );

    useAppShortcut(
      "Mod+Shift+E",
      (keyboardEvent) => {
        if (!showBookingFormActions) return;
        keyboardEvent.preventDefault();
        keyboardEvent.stopPropagation();
        formActionsRef.current?.triggerRescheduleShortcut();
      },
      {
        ...EVENT_FORM_PLAIN_HOTKEY_OPTIONS,
        shortcutId: "edit-reschedule-meeting",
      },
    );

    useAppShortcut(
      "Mod+Enter",
      (e) => {
        e.preventDefault();
        commitFocusedTimePickerDraft(document.activeElement);
        onSubmitForm();
      },
      { ...EVENT_FORM_PLAIN_HOTKEY_OPTIONS, shortcutId: "edit-save" },
    );

    useAppShortcut(
      APP_SHORTCUT_BINDINGS.editSaveThisOnly.hotkey,
      (e) => {
        e.preventDefault();
        commitFocusedTimePickerDraft(document.activeElement);
        onSubmitForm("keyboard", "skip");
      },
      {
        ...EVENT_FORM_PLAIN_HOTKEY_OPTIONS,
        shortcutId: "edit-save-this-only",
        enabled: canSaveThisEventOnly,
      },
    );

    useAppShortcut(
      EVENT_FORM_TOGGLE_ALL_DAY_HOTKEY,
      (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (isReadOnly || isScheduleLocked) return;
        onToggleAllDay(category !== Categories_Event.ALLDAY);
      },
      {
        ...EVENT_FORM_PLAIN_HOTKEY_OPTIONS,
        preventDefault: true,
        stopPropagation: true,
        shortcutId: "edit-toggle-all-day",
        enabled: !isReadOnly && !isScheduleLocked,
      },
    );

    const { isConfirmOpen, onCancelConfirm, onDiscardConfirm, requestClose } =
      useEscapeToCloseForm(onClose, {
        onEscapeBeforeClose: () =>
          formActionsRef.current?.consumeEscapeForCancelConfirm() ?? false,
      });

    const onSubmitFormRef = useRef(onSubmitForm);
    onSubmitFormRef.current = onSubmitForm;
    const onToggleAllDayRef = useRef(onToggleAllDay);
    onToggleAllDayRef.current = onToggleAllDay;
    const categoryRef = useRef(category);
    categoryRef.current = category;

    useEffect(() => {
      eventFormCmdActions.register({
        handlers: {
          onSave: () => onSubmitFormRef.current("keyboard"),
          onSaveThisEventOnly: () =>
            onSubmitFormRef.current("keyboard", "skip"),
          onDuplicate: onDuplicateEvent,
          onDelete: onDeleteEvent,
          onClose: requestClose,
          onCopyMeetingLink: () => {
            if (meetingLinkUrl) void copyMeetingLinkUrl(meetingLinkUrl);
          },
          onOpenMeetingLink: () => {
            if (meetingLinkUrl) openExternalUrl(meetingLinkUrl);
          },
          onJumpToActions: () => {
            focusEventFormField("actions");
          },
          onToggleAllDay: () => {
            if (isReadOnly || isScheduleLocked) return;
            onToggleAllDayRef.current(
              categoryRef.current !== Categories_Event.ALLDAY,
            );
          },
          onCancelMeeting: () => {
            formActionsRef.current?.triggerCancelShortcut();
          },
          onRescheduleMeeting: () => {
            formActionsRef.current?.triggerRescheduleShortcut();
          },
        },
        canSaveThisEventOnly,
        hasMeetingLink: Boolean(meetingLinkUrl),
        isExistingEvent,
        isReadOnly,
        isScheduleLocked,
        showBookingFormActions,
      });

      return () => {
        eventFormCmdActions.clear();
      };
    }, [
      canSaveThisEventOnly,
      isExistingEvent,
      isReadOnly,
      isScheduleLocked,
      meetingLinkUrl,
      onDeleteEvent,
      onDuplicateEvent,
      requestClose,
      showBookingFormActions,
    ]);

    const { areHintsVisible } = useFormDigitJumpShortcut({
      isFieldVisible: isFieldJumpVisible,
    });
    const { digitFlashField, onFormFocusIn, onFormPointerDown } =
      usePointerFormFieldDigitTeach();
    const syncEventFormFocus = useEventFormFocusStore(
      (state) => state.syncFromDocument,
    );

    useEffect(() => {
      syncEventFormFocus();
      return () => {
        useEventFormFocusStore.setState({
          focusInsideForm: false,
          tabNavigationApplies: false,
        });
      };
    }, [syncEventFormFocus]);

    const onFormFocusCapture = useCallback(
      (event: React.FocusEvent<HTMLElement>) => {
        onFormFocusIn(event);
        syncEventFormFocus();
      },
      [onFormFocusIn, syncEventFormFocus],
    );

    const onFormBlurCapture = useCallback(() => {
      queueMicrotask(() => syncEventFormFocus());
    }, [syncEventFormFocus]);

    const titleFieldError = resolveEventFormFieldError(
      fieldErrors,
      TITLE_ERROR_FIELDS,
    );
    const calendarFieldError = resolveEventFormFieldError(
      fieldErrors,
      CALENDAR_ERROR_FIELDS,
    );
    const scheduleFieldError = resolveEventFormFieldError(
      fieldErrors,
      SCHEDULE_ERROR_FIELDS,
    );
    const recurrenceFieldError = resolveEventFormFieldError(
      fieldErrors,
      RECURRENCE_ERROR_FIELDS,
    );

    useEffect(() => {
      if (!fieldErrors || Object.keys(fieldErrors).length === 0) return;

      for (const field of FIELD_CONTROL_FOCUS_ORDER) {
        if (!(field in fieldErrors)) continue;
        const controlId = controlIdForFieldError(field);
        if (!controlId) continue;
        const control = document.getElementById(controlId);
        if (control instanceof HTMLElement) {
          control.focus();
          break;
        }
      }
    }, [fieldErrors]);

    return (
      <>
        <EventFormShell
          {...props}
          name={ID_EVENT_FORM}
          onMouseUp={() => {
            datePickers.closeAll();
          }}
          onMouseDown={(e) => {
            e.stopPropagation();
          }}
          onPointerDown={onFormPointerDown}
          onFocusCapture={onFormFocusCapture}
          onBlurCapture={onFormBlurCapture}
        >
          <div className="sticky top-0 z-10 shrink-0 bg-surface-panel px-4 pt-3 pb-2">
            <FormActionsRow
              ref={formActionsRef}
              bookingLinks={bookingLinks}
              guestDisplayName={bookingGuestDisplayName}
              isExistingEvent={isExistingEvent}
              isReadOnly={isReadOnly}
              onClose={requestClose}
              onDelete={onDeleteEvent}
              onDuplicate={onDuplicateEvent}
            />
          </div>

          {/* Scrollable body; the save footer below stays pinned. */}
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pt-1 pb-4 [scrollbar-gutter:stable]">
            {/* Focusable with withUnderline is a fragment (input +
              divider). Wrap it so those stack in a box; otherwise they
              become flex siblings of the column body and the 100%-wide
              underline is a separate gap-3 item. */}
            <div className="min-w-0">
              <Focusable
                id={EVENT_FORM_TITLE_ID}
                ref={titleInputRef}
                Component="input"
                className={classNames(
                  INPUT_RESET_CLASSNAME,
                  // w-full: an input's intrinsic size-attribute width would
                  // overflow the sidebar-width form and force horizontal scroll
                  "w-full bg-transparent font-semibold text-xl",
                )}
                autoFocus
                disabled={isReadOnly}
                onBlur={flushContentDraftSync}
                onChange={onChangeTitle}
                onKeyDown={handleIgnoredKeys}
                placeholder="Title"
                aria-label="Title"
                name="Event Title"
                aria-invalid={titleFieldError.message ? true : undefined}
                aria-describedby={titleFieldError.describedBy}
                underlineColor={eventColor}
                {...(isBusy
                  ? { value: BUSY_EVENT_TITLE }
                  : { defaultValue: displayTitle })}
                withUnderline
              />
            </div>

            {/* Same fieldset mechanism as the title above, covering
              date/recurrence/calendar/description in one wrapper. Its
              display: contents keeps the cards direct flex items of the
              gap-3 body. */}
            <fieldset className="contents" disabled={isReadOnly}>
              <FormCard>
                <ProviderManagedFieldShield
                  active={showProviderManagedStagingUx}
                  message={scheduleManagedToast}
                >
                  <fieldset
                    id={EVENT_FORM_SCHEDULE_ID}
                    aria-label="Event schedule"
                    aria-invalid={scheduleFieldError.message ? true : undefined}
                    aria-describedby={scheduleFieldError.describedBy}
                    tabIndex={scheduleFieldError.message ? -1 : undefined}
                    disabled={isScheduleLocked}
                    className={classNames(
                      "min-w-0 rounded-xs border-0 p-0",
                      scheduleFieldError.message && "ring-1 ring-error",
                    )}
                  >
                    <DateControlsSection
                      dateTimeSectionProps={dateTimeSectionProps}
                      eventCategory={category}
                      onToggleAllDay={onToggleAllDay}
                      showAllDayShortcut={!isScheduleLocked}
                    />
                  </fieldset>
                </ProviderManagedFieldShield>

                <ProviderManagedFieldShield
                  active={showProviderManagedStagingUx}
                  message={recurrenceManagedToast}
                >
                  <fieldset
                    id={EVENT_FORM_RECURRENCE_ID}
                    aria-label="Recurrence"
                    aria-invalid={
                      recurrenceFieldError.message ? true : undefined
                    }
                    aria-describedby={recurrenceFieldError.describedBy}
                    tabIndex={recurrenceFieldError.message ? -1 : undefined}
                    disabled={isScheduleLocked}
                    className={classNames(
                      "min-w-0 rounded-xs border-0 p-0",
                      recurrenceFieldError.message && "ring-1 ring-error",
                    )}
                  >
                    <RecurrenceSection {...recurrenceSectionProps} />
                  </fieldset>
                </ProviderManagedFieldShield>
              </FormCard>

              <FormCard>
                {draft.kind === "create" ? (
                  <CalendarSelect
                    id={EVENT_FORM_CALENDAR_ID}
                    onChange={onSelectCalendar}
                    value={draft.values.calendarId}
                    error={calendarFieldError.message}
                    errorId={calendarFieldError.describedBy}
                  />
                ) : (
                  <p className="text-text-muted text-xs">
                    Calendar: {originalCalendarName}
                  </p>
                )}
                <EventColorPicker
                  id={EVENT_FORM_COLOR_ID}
                  value={color}
                  onChange={(next) => patchDraftFields({ color: next })}
                />
              </FormCard>

              <FormCard>
                <FormCardIconRow
                  icon={
                    locationInputValue ? (
                      <a
                        href={mapsUrlForLocation(locationInputValue)}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Open in Google Maps"
                        className="text-text-muted hover:text-text"
                      >
                        <MapPinIcon size={16} />
                      </a>
                    ) : (
                      <MapPinIcon size={16} />
                    )
                  }
                >
                  <LocationField
                    id={EVENT_FORM_LOCATION_ID}
                    apiKey={ENV_WEB.GOOGLE_PLACES_API_KEY}
                    className={FORM_CARD_FIELD_INPUT_CLASSNAME}
                    disabled={isReadOnly}
                    onChange={onChangeLocation}
                    onBlur={flushContentDraftSync}
                    onKeyDown={handleIgnoredKeys}
                    value={locationInputValue}
                  />
                </FormCardIconRow>
                {(eventLinks.length > 0 || (!isReadOnly && !isBusy)) && (
                  <FormCardIconRow icon={<LinkSimpleIcon size={16} />}>
                    <EventLinksField
                      links={eventLinks}
                      editable={!isReadOnly && !isBusy}
                      onAddLink={(url) => {
                        // Latest typed description, pushed now so the editor
                        // reloads with the link in it.
                        const current =
                          latestDraftRef.current?.values.description ??
                          description;
                        patchDraftFields(
                          {
                            description: appendLinkToDescription(current, url),
                          },
                          { urgent: true },
                        );
                        setDescriptionRevision((revision) => revision + 1);
                      }}
                      targetId={
                        showCreateConferenceSwitch
                          ? undefined
                          : EVENT_FORM_CONFERENCE_ID
                      }
                      onKeyDown={handleIgnoredKeys}
                    />
                  </FormCardIconRow>
                )}
                {showCreateConferenceSwitch && (
                  <FormCardIconRow icon={<VideoCameraIcon size={16} />}>
                    <Switch
                      id={EVENT_FORM_CONFERENCE_ID}
                      checked={draft.values.createConference ?? false}
                      onCheckedChange={onCreateConferenceChange}
                      label={`Add ${CONFERENCE_KIND_LABEL[conferenceKind]}`}
                      labelClassName="text-text-muted"
                      rowClassName="w-full justify-between"
                      shortcutKeys={["="]}
                    />
                  </FormCardIconRow>
                )}
                {showAttendeeEditor && (
                  <FormCardIconRow icon={<UsersIcon size={16} />}>
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      {attendeeChipTally && (
                        <p className="text-text-muted text-xs">
                          {attendeeChipTally}
                        </p>
                      )}
                      {guestEditIsSeriesWide && (
                        <p className="text-text-muted text-xs">
                          Guest changes apply to all events in this series.
                        </p>
                      )}
                      <AttendeeField
                        id={EVENT_FORM_ATTENDEES_ID}
                        value={attendeeChips}
                        onChange={(next) =>
                          patchDraftFields(
                            { attendees: next },
                            { urgent: true },
                          )
                        }
                        statusByEmail={attendeeRsvpByEmail}
                        suggestionSource={contactSuggestionSource}
                        noMatchFooter={
                          contactsOfferConnection ? (
                            <EnableContactSuggestionsNudge
                              connection={contactsOfferConnection}
                            />
                          ) : null
                        }
                      />
                    </div>
                  </FormCardIconRow>
                )}
              </FormCard>

              <FormCard>
                <DescriptionEditor
                  id={EVENT_FORM_DESCRIPTION_ID}
                  resetKey={`${draft.kind === "edit" ? draft.source.id : "create"}:${descriptionRevision}`}
                  value={description}
                  onChange={(html) => patchDraftFields({ description: html })}
                  editable={!isReadOnly}
                  underlineColor={eventColor}
                  onKeyDown={handleIgnoredKeys}
                  suppressLinkShortcutHints={showBookingFormActions}
                />
              </FormCard>
            </fieldset>

            {/* Outside the fieldset (like the details section below): RSVP
              must stay interactive on a read-only calendar. */}
            {showRsvpControl && rsvpSource && rsvpAccountEmail && (
              <RsvpControl
                id={EVENT_FORM_RSVP_ID}
                event={rsvpSource}
                accountEmail={rsvpAccountEmail}
              />
            )}

            {/* Outside the fieldset: read-only display, not an editable
              control, so it stays interactive (the "+N more" toggle) even
              when the event itself is read-only. Renders its own card
              styling and returns null when the event has none of this data.
              Prefers the live cache content so other attendees' RSVP changes
              (SSE) and the user's own optimistic answer paint immediately. */}
            {sourceDetails && (
              <EventDetailsSection
                details={liveDetails ?? sourceDetails}
                hideAttendees={showAttendeeEditor}
              />
            )}

            {isScheduleLocked && !IS_EVENT_SIDEBAR_STAGING_UX && (
              <p role="note" className="text-text-muted text-xs">
                {providerManagedScheduleNote(attendeeCalendar)}
              </p>
            )}

            {isReadOnly && (
              <p role="note" className="text-text-muted text-xs">
                Read-only. You don't have permission to edit this event.
              </p>
            )}
          </div>

          {!isReadOnly && (
            <div
              className="flex min-h-0 flex-col"
              data-testid="event-form-save-footer"
            >
              {fieldErrors && Object.keys(fieldErrors).length > 0 ? (
                <ul
                  className="flex list-none flex-col gap-1 border-border border-t px-4 pt-3 text-error text-xs"
                  role="alert"
                >
                  {Object.entries(fieldErrors).map(([field, message]) => (
                    <li key={field} id={eventFormErrorId(field)}>
                      {message}
                    </li>
                  ))}
                </ul>
              ) : null}
              <SaveSection
                onSubmit={() => onSubmitForm("click")}
                onSaveThisEventOnly={
                  canSaveThisEventOnly
                    ? () => onSubmitForm("click", "skip")
                    : undefined
                }
              />
            </div>
          )}
        </EventFormShell>
        <DiscardUnsavedChangesDialog
          isOpen={isConfirmOpen}
          onCancel={onCancelConfirm}
          onDiscard={onDiscardConfirm}
        />
        <FormDigitHintOverlay
          digitRows={formDigitRows}
          highlightField={digitFlashField}
          visible={areHintsVisible}
        />
      </>
    );
  },
  fastDeepEqual,
);

EventForm.displayName = "EventForm";
