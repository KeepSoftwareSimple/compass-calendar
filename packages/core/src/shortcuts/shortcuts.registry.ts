import {
  APP_SHORTCUT_BINDINGS,
  editSequenceRegistryKeys,
  hotkeyKeycaps,
} from "@core/shortcuts/app-shortcut-bindings";
import { EDIT_SEQUENCE_LETTER_FIELDS } from "@core/shortcuts/edit-sequence.fields";
import { KEYMAP } from "@core/shortcuts/keymap";
import { type Shortcut } from "@core/shortcuts/shortcut.types";

const B = APP_SHORTCUT_BINDINGS;

/**
 * Shortcut registry: the display source for the `?` legend overlay. Each
 * shortcut has an id, section, label, and optional context predicate; the
 * predicate determines visibility based on app state.
 *
 * Runtime bindings live in {@link KEYMAP} and {@link APP_SHORTCUT_BINDINGS};
 * legend rows derive from those tables so a remap updates behavior and the
 * overlay together.
 */
export const SHORTCUTS_REGISTRY = [
  // Navigate - Up Next
  {
    id: "nav-up-next",
    keys: [...B.navUpNext.keycaps],
    label: "Open Up Next event",
    section: "navigate",
  },
  {
    id: "nav-join-meeting",
    keys: [...B.navJoinMeeting.keycaps],
    label: "Join meeting",
    section: "navigate",
  },

  // Navigate - Life view only
  {
    id: "nav-life-prev",
    keys: [...B.navLifePrevious.keycaps],
    label: "Previous life variation",
    section: "navigate",
    when: { lifeView: true },
  },
  {
    id: "nav-life-next",
    keys: [...B.navLifeNext.keycaps],
    label: "Next life variation",
    section: "navigate",
    when: { lifeView: true },
  },
  {
    id: "nav-life-current",
    keys: [...B.navLifeCurrent.keycaps],
    label: "Focus current week",
    section: "navigate",
    when: { lifeView: true },
  },
  {
    id: "nav-life-events-up",
    keys: [...B.navLifeEventsUp.keycaps],
    label: "Scroll week events up",
    section: "navigate",
    when: { lifeView: true },
  },
  {
    id: "nav-life-events-down",
    keys: [...B.navLifeEventsDown.keycaps],
    label: "Scroll week events down",
    section: "navigate",
    when: { lifeView: true },
  },

  // Navigate - Day/Week views
  {
    id: "nav-previous",
    keys: [...B.navPrevious.keycaps],
    label: "Previous",
    section: "navigate",
  },
  {
    id: "nav-next",
    keys: [...B.navNext.keycaps],
    label: "Next",
    section: "navigate",
  },
  {
    id: "nav-shift-left",
    keys: [...B.navShiftLeft.keycaps],
    label: "Shift view back one day",
    section: "navigate",
  },
  {
    id: "nav-shift-right",
    keys: [...B.navShiftRight.keycaps],
    label: "Shift view forward one day",
    section: "navigate",
  },
  {
    id: "nav-month-prev",
    keys: [...B.navMonthPrev.keycaps],
    label: "Previous month in picker",
    section: "navigate",
  },
  {
    id: "nav-month-next",
    keys: [...B.navMonthNext.keycaps],
    label: "Next month in picker",
    section: "navigate",
  },
  {
    id: "nav-month-current",
    keys: [...B.navMonthCurrent.keycaps],
    label: "Go to this month in picker",
    section: "navigate",
  },
  {
    id: "nav-picker-step",
    keys: [...KEYMAP.moveFocus.keycaps],
    label: "Move the month picker by a week (Enter opens it)",
    section: "navigate",
  },
  {
    id: "nav-today",
    keys: [...B.navToday.keycaps],
    label: "Go to today",
    section: "navigate",
  },
  {
    id: "nav-go-to-date",
    keys: [...B.navGoToDate.keycaps],
    label: "Go to a date (type it in the palette)",
    section: "navigate",
  },
  {
    id: "nav-scroll-up",
    keys: [...B.navScrollUp.keycaps],
    label: "Scroll grid up",
    section: "navigate",
  },
  {
    id: "nav-scroll-down",
    keys: [...B.navScrollDown.keycaps],
    label: "Scroll grid down",
    section: "navigate",
  },
  {
    id: "nav-scroll-hour-up",
    keys: [...B.navScrollHourUp.keycaps],
    label: "Scroll grid up one hour",
    section: "navigate",
  },
  {
    id: "nav-scroll-hour-down",
    keys: [...B.navScrollHourDown.keycaps],
    label: "Scroll grid down one hour",
    section: "navigate",
  },
  {
    id: "nav-toggle-allday",
    keys: [...B.navToggleAllDay.keycaps],
    label: "Expand or collapse all-day events",
    section: "navigate",
  },

  // Navigate - View switchers (all views)
  {
    id: "nav-day-view",
    keys: [...B.navDayView.keycaps],
    label: "Go to Day view",
    section: "navigate",
  },
  {
    id: "nav-week-view",
    keys: [...B.navWeekView.keycaps],
    label: "Go to Week view",
    section: "navigate",
  },
  {
    id: "nav-month-view",
    keys: [...B.navMonthView.keycaps],
    label: "Go to Month view",
    section: "navigate",
  },
  {
    id: "nav-life-view",
    keys: [...B.navLifeView.keycaps],
    label: "Go to Life view",
    section: "navigate",
  },

  // Create
  {
    id: "create-timed",
    keys: [KEYMAP.createEvent.hotkey.toLowerCase()],
    label: "Create timed event",
    section: "create",
    requiresWrite: true,
  },
  {
    id: "create-allday",
    keys: [...B.createAllDay.keycaps],
    label: "Create all-day event",
    section: "create",
    requiresWrite: true,
  },
  {
    id: "create-place-timed",
    keys: ["Shift", "Arrow keys"],
    label: "Place timed draft on grid",
    section: "create",
    requiresWrite: true,
  },
  {
    id: "create-typed-time",
    keys: ["1130"],
    label: "Create draft at a typed time (press F to see open slots)",
    section: "create",
    requiresWrite: true,
  },
  {
    id: "create-place-discard",
    keys: [...B.createPlaceDiscard.keycaps],
    label: "Discard placed draft",
    section: "create",
  },

  // Focus
  {
    id: "focus-sidebar",
    keys: [...B.focusSidebar.keycaps],
    label: "Move focus right (sidebar or event form)",
    section: "focus",
  },
  {
    id: "focus-event",
    keys: [...B.focusEvent.keycaps],
    label: "Move focus left (calendar grid)",
    section: "focus",
  },
  {
    id: "focus-shift-hold",
    keys: [KEYMAP.eventJump.bareLetter],
    label: "Flash jump keys",
    section: "focus",
  },
  {
    id: "focus-week-day",
    keys: [...B.focusWeekDay.keycaps],
    label: "Focus a day's events (Shift + M T W R F, Shift + S then U or A)",
    section: "focus",
  },
  {
    id: "focus-notice",
    keys: [...B.focusNotice.keycaps],
    label: "Focus latest notice",
    section: "focus",
  },
  {
    id: "focus-calendar-digit",
    keys: [...B.focusCalendarDigit.keycaps],
    label: "Show or hide a calendar by number (in the focused list)",
    section: "focus",
  },
  {
    id: "focus-calendar-only",
    keys: [...B.focusCalendarOnly.keycaps],
    label: "Show only one calendar (hold Shift to see keys), again to show all",
    section: "focus",
  },
  // One row instead of one per target: the digit assignment lives in
  // page-jump.targets.ts, and in-the-moment discovery is the hold-Mod hint
  // overlay's job (mirrors edit-jump-field-digit below).
  {
    id: "focus-page-jump",
    keys: [...KEYMAP.jumpPageTarget.keycaps],
    label: "Jump to a page area (hold Mod for hints)",
    section: "focus",
  },
  {
    id: "focus-find-event",
    keys: [...KEYMAP.commandPalette.keycaps],
    label: "Find an event by title",
    section: "focus",
  },

  // Edit
  {
    id: "edit-open",
    keys: [...B.editOpen.keycaps],
    label: "Open focused event",
    section: "edit",
  },
  // Generated from the behavioral source of truth, so the legend cannot drift
  // from what the keys actually do. Listed unconditionally: the legend is a
  // reference, and gating these on live DOM focus made them vanish the moment
  // the legend took focus to open. In-the-moment discovery is the which-key
  // menu's job instead.
  ...EDIT_SEQUENCE_LETTER_FIELDS.map(({ field, key, label }) => ({
    id: `edit-focus-${field}` as const,
    keys: editSequenceRegistryKeys(key),
    label: `Edit ${label.toLowerCase()}`,
    section: "edit" as const,
    requiresWrite: true as const,
  })),
  {
    id: "edit-delete",
    keys: [...B.editDelete.keycaps],
    label: "Delete focused event",
    section: "edit",
    requiresWrite: true,
  },
  {
    id: "edit-delete-this-only",
    keys: hotkeyKeycaps("Mod+Delete"),
    label: "Delete only this occurrence, no series prompt",
    section: "edit",
    requiresWrite: true,
  },
  {
    id: "edit-duplicate",
    keys: [...B.editDuplicate.keycaps],
    label: "Duplicate focused event",
    section: "edit",
    requiresWrite: true,
  },
  {
    id: "edit-copy",
    keys: [...B.editCopy.keycaps],
    label: "Copy focused event",
    section: "edit",
    requiresWrite: true,
  },
  {
    id: "edit-paste",
    keys: [...B.editPaste.keycaps],
    label: "Paste copied event on the selected day",
    section: "edit",
    requiresWrite: true,
  },
  {
    // Shift+F10 also opens this menu on platforms that have a context-menu key
    // (the browser turns it into a contextmenu event). It is deliberately not
    // listed here: it would be a second row with this exact label.
    id: "edit-menu",
    keys: [...B.editMenuLegendKeycaps],
    keyAlternatives: true,
    label: "Open event menu",
    section: "edit",
    requiresWrite: true,
  },
  {
    id: "edit-hide",
    keys: [...B.editHide.keycaps],
    label: "Hide or show focused event",
    section: "edit",
  },
  // Not form-gated: works on the focused grid event and in the open form.
  {
    id: "edit-open-location",
    keys: [...B.editOpenLocation.keycaps],
    label: "Open location in Google Maps",
    section: "edit",
  },
  {
    id: "edit-open-meeting-link",
    keys: [...B.editOpenMeetingLink.keycaps],
    label: "Open link",
    section: "edit",
  },
  {
    id: "edit-copy-meeting-link",
    keys: [...B.editCopyMeetingLink.keycaps],
    label: "Copy link",
    section: "edit",
  },
  {
    id: "edit-save",
    keys: [...B.editSave.keycaps],
    label: "Save event form",
    section: "edit",
    when: { isFormOpen: true },
    requiresWrite: true,
  },
  {
    id: "edit-save-this-only",
    keys: [...B.editSaveThisOnly.keycaps],
    label: "Save only this occurrence, no series prompt",
    section: "edit",
    when: { isFormOpen: true },
    requiresWrite: true,
  },
  // One row instead of seven duplicates of the rows above: `Mod+E` is the same
  // leader, for when the caret is already in a field and a bare `e` would type.
  {
    id: "edit-field-leader-in-form",
    keys: [...B.editFieldLeaderInForm.keycaps],
    label: "Same field jumps while typing",
    section: "edit",
    when: { isFormOpen: true },
    requiresWrite: true,
  },
  // One row instead of eight duplicates: the digit assignment is the same
  // table as edit-focus-* above (just numbered instead of lettered), and
  // in-the-moment discovery is the hold-Mod hint overlay's job.
  {
    id: "edit-jump-field-digit",
    keys: [...KEYMAP.jumpFormField.keycaps],
    label: "Jump to form field or actions (hold Mod for hints)",
    section: "edit",
    when: { isFormOpen: true },
    requiresWrite: true,
  },
  // Called out separately from the digit row above: the actions toolbar is
  // the one jump target that isn't a field, and it's the only place Duplicate
  // and Delete are visible.
  {
    id: "edit-form-actions",
    keys: [...B.editFormActions.keycaps],
    label: "Jump to event actions",
    section: "edit",
    when: { isFormOpen: true },
    requiresWrite: true,
  },
  {
    id: "edit-toggle-all-day",
    keys: [...B.editToggleAllDay.keycaps],
    label: "Toggle all day on open event",
    section: "edit",
    when: { isFormOpen: true },
    requiresWrite: true,
  },
  {
    id: "edit-cancel-meeting",
    keys: [...B.editCancelMeeting.keycaps],
    label: "Cancel booked meeting (confirm twice)",
    section: "edit",
    when: { isFormOpen: true },
    requiresWrite: true,
  },
  {
    id: "edit-reschedule-meeting",
    keys: [...B.editRescheduleMeeting.keycaps],
    label: "Reschedule booked meeting",
    section: "edit",
    when: { isFormOpen: true },
    requiresWrite: true,
  },
  {
    id: "edit-copy-description-link",
    keys: [...B.editCopyDescriptionLink.keycaps],
    label: "Copy link in event description",
    section: "edit",
    when: { isFormOpen: true },
  },
  {
    id: "edit-open-description-link",
    keys: [...B.editOpenDescriptionLink.keycaps],
    label: "Open focused description link",
    section: "edit",
    when: { isFormOpen: true },
  },
  // Not form-gated: the same digit pick also runs in the event context
  // menu's color swatch strip, independent of whether the form is open.
  {
    id: "edit-pick-by-number",
    keys: ["1-9", "0", "-", "="],
    label: "Pick focused color or calendar",
    section: "edit",
    requiresWrite: true,
  },
  {
    id: "edit-focus-prev",
    keys: [KEYMAP.moveFocus.hotkeys.up],
    label: "Focus previous event",
    section: "edit",
  },
  {
    id: "edit-focus-next",
    keys: [KEYMAP.moveFocus.hotkeys.down],
    label: "Focus next event",
    section: "edit",
  },
  {
    id: "edit-focus-left",
    keys: [KEYMAP.moveFocus.hotkeys.left],
    label: "Focus event on previous day",
    section: "edit",
  },
  {
    id: "edit-focus-right",
    keys: [KEYMAP.moveFocus.hotkeys.right],
    label: "Focus event on next day",
    section: "edit",
  },
  {
    id: "edit-move",
    keys: ["Arrow keys"],
    label: "Move draft event",
    section: "edit",
    requiresWrite: true,
  },
  {
    id: "edit-move-prev-day",
    keys: hotkeyKeycaps(KEYMAP.moveEvent.hotkeys.left),
    label: "Move event to previous day",
    section: "edit",
    requiresWrite: true,
  },
  {
    id: "edit-move-next-day",
    keys: hotkeyKeycaps(KEYMAP.moveEvent.hotkeys.right),
    label: "Move event to next day",
    section: "edit",
    requiresWrite: true,
  },
  {
    id: "edit-move-earlier",
    keys: hotkeyKeycaps(KEYMAP.moveEvent.hotkeys.up),
    label: "Move event 15 min earlier",
    section: "edit",
    requiresWrite: true,
  },
  {
    id: "edit-move-later",
    keys: hotkeyKeycaps(KEYMAP.moveEvent.hotkeys.down),
    label: "Move event 15 min later",
    section: "edit",
    requiresWrite: true,
  },
  {
    id: "edit-move-this-only",
    keys: hotkeyKeycaps(KEYMAP.moveEvent.thisOnlyHotkeys.down),
    label: "Move only this occurrence, no series prompt",
    section: "edit",
    requiresWrite: true,
  },
  {
    id: "edit-move-hour-earlier",
    keys: hotkeyKeycaps(KEYMAP.moveEvent.coarseHotkeys.up),
    label: "Move event an hour earlier",
    section: "edit",
    requiresWrite: true,
  },
  {
    id: "edit-move-hour-later",
    keys: hotkeyKeycaps(KEYMAP.moveEvent.coarseHotkeys.down),
    label: "Move event an hour later",
    section: "edit",
    requiresWrite: true,
  },
  {
    id: "edit-move-week-earlier",
    keys: hotkeyKeycaps(KEYMAP.moveEvent.coarseHotkeys.left),
    label: "Move event a week earlier",
    section: "edit",
    requiresWrite: true,
  },
  {
    id: "edit-move-week-later",
    keys: hotkeyKeycaps(KEYMAP.moveEvent.coarseHotkeys.right),
    label: "Move event a week later",
    section: "edit",
    requiresWrite: true,
  },
  {
    id: "edit-cycle-edge",
    keys: [KEYMAP.edgeFocus.hotkey],
    label: "Cycle start/end edge focus",
    section: "edit",
    requiresWrite: true,
  },
  {
    id: "edit-move-edge",
    keys: ["Shift", "Arrow keys"],
    label: "Move only the focused edge",
    section: "edit",
    requiresWrite: true,
  },

  // Other
  {
    id: "other-sidebar",
    keys: [...B.otherSidebar.keycaps],
    label: "Toggle sidebar",
    section: "other",
  },
  {
    id: "other-shortcuts",
    keys: [...B.otherShortcuts.keycaps],
    label: "Toggle shortcuts",
    section: "other",
  },
  {
    id: "other-palette",
    keys: [...KEYMAP.commandPalette.keycaps],
    label: "Command Palette",
    section: "other",
  },
  {
    id: "other-subscribe",
    keys: [...B.otherSubscribe.keycaps],
    label: "Subscribe now",
    section: "other",
    when: { isTrialing: true },
  },
  {
    id: "other-settings",
    keys: [...B.otherSettings.keycaps],
    label: "Settings",
    section: "other",
  },
  {
    id: "other-meeting-settings",
    keys: [...B.otherMeetingSettings.keycaps],
    label: "Meeting page settings",
    section: "other",
  },
  {
    id: "other-undo",
    keys: hotkeyKeycaps(KEYMAP.undo.hotkey),
    label: "Undo last change",
    section: "other",
    requiresWrite: true,
  },
  {
    id: "other-redo",
    keys: hotkeyKeycaps(KEYMAP.redo.hotkey),
    label: "Redo last change",
    section: "other",
    requiresWrite: true,
  },
  {
    id: "other-share-availability",
    keys: [...B.otherShareAvailability.keycaps],
    label: "Share availability",
    section: "other",
  },
  {
    id: "other-time-travel",
    keys: [...B.otherTimeTravel.keycaps],
    label: "Show second timezone",
    section: "other",
  },
  {
    id: "other-timezone-mismatch-switch",
    keys: ["H"],
    label: "Switch to device timezone (mismatch banner)",
    section: "other",
  },
  {
    id: "other-timezone-mismatch-keep",
    keys: ["P"],
    label: "Keep calendar timezone (mismatch banner)",
    section: "other",
  },
] as const satisfies readonly Shortcut[];

export type ShortcutRegistryId = (typeof SHORTCUTS_REGISTRY)[number]["id"];
