export const BOOKING_SELECT_CLASS_NAME =
  "c-focus-ring h-8 w-full rounded-xs border border-border-strong bg-surface px-2 text-sm text-text hover:bg-surface-panel";

/** Shared text/number inputs in booking settings and the setup wizard. */
export const BOOKING_TEXT_INPUT_CLASS_NAME =
  "c-focus-ring h-8 rounded-xs border border-border-strong bg-surface px-2.5 text-sm text-text aria-invalid:border-error";

/**
 * Multi-line inputs. Same box as text inputs, but sized by rows with the
 * same inner padding, so the placeholder lines up with the other fields.
 */
export const BOOKING_TEXTAREA_CLASS_NAME =
  "c-focus-ring block min-h-16 w-full resize-y rounded-xs border border-border-strong bg-surface px-2.5 py-1.5 text-sm text-text leading-5 aria-invalid:border-error";

/** Every button on the Meeting form: one size, as tall as the inputs. */
export const BOOKING_BUTTON_CLASS_NAME =
  "c-button h-8 shrink-0 gap-1.5 self-start whitespace-nowrap px-3";

export const BOOKING_PRIMARY_BUTTON_CLASS_NAME = `${BOOKING_BUTTON_CLASS_NAME} c-button-primary`;

export const BOOKING_SECONDARY_BUTTON_CLASS_NAME = `${BOOKING_BUTTON_CLASS_NAME} c-button-secondary`;

/** A top-level group of the Meeting form. The form spaces groups apart. */
export const BOOKING_SECTION_CLASS_NAME = "flex flex-col gap-2";

/** Group titles: Pay to book, Weekly hours, More options. */
export const BOOKING_SECTION_HEADING_CLASS_NAME =
  "font-medium text-sm text-text";

/** A box inside a section, for a preview or a notice. */
export const BOOKING_CARD_CLASS_NAME =
  "flex flex-col gap-2 rounded-md border border-border p-3";
