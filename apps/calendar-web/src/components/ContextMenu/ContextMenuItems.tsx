import { Clock } from "@phosphor-icons/react/dist/csr/Clock";
import { Copy } from "@phosphor-icons/react/dist/csr/Copy";
import { Eye } from "@phosphor-icons/react/dist/csr/Eye";
import { EyeSlash } from "@phosphor-icons/react/dist/csr/EyeSlash";
import { LinkSimple } from "@phosphor-icons/react/dist/csr/LinkSimple";
import { MapPin } from "@phosphor-icons/react/dist/csr/MapPin";
import { MapTrifold } from "@phosphor-icons/react/dist/csr/MapTrifold";
import { PenNib } from "@phosphor-icons/react/dist/csr/PenNib";
import { TextAlignLeft } from "@phosphor-icons/react/dist/csr/TextAlignLeft";
import { Trash } from "@phosphor-icons/react/dist/csr/Trash";
import type React from "react";
import { createContext, useContext } from "react";
import { APP_SHORTCUT_BINDINGS } from "@core/shortcuts/app-shortcut-bindings";
import { HIDE_EVENT_LETTER } from "@core/shortcuts/binding-keycaps.constants";
import {
  type EventColorSlot,
  EventColorSlotSchema,
} from "@core/types/event-color.contracts";
import {
  isEventReadOnly,
  useCalendarLookup,
} from "@web/calendars/useCalendarLookup";
import { ID_CONTEXT_MENU_ITEMS } from "@web/common/constants/web.constants";
import {
  EVENT_COLOR_SLOT_HEX,
  eventColorLabel,
} from "@web/common/styles/theme.util";
import { type GridEvent } from "@web/common/types/web.event.types";
import { openExternalUrl } from "@web/common/utils/browser/open-external-url.util";
import { getGridCardTimesLabel } from "@web/common/utils/datetime/web.date.util";
import { descriptionToPlainText } from "@web/components/DescriptionEditor/plain-text-description";
import { ShortcutKeys } from "@web/components/Shortcuts/ShortcutKeys";
import { getEventLinks } from "@web/events/event-links.util";
import {
  useHiddenEventIds,
  useToggleEventHidden,
} from "@web/events/hidden/hidden-events.query";
import { draftActions } from "@web/events/stores/draft.store";
import {
  digitPickIndex,
  PICK_KEY_LABELS,
} from "@web/shortcuts/digit-pick.util";
import { isBareLetterKey } from "@web/shortcuts/is-bare-letter-key";
import { pulseClickTaughtShortcut } from "@web/shortcuts/pointer-intent/pulseClickTaughtShortcut";
import { isRealMouseClick } from "@web/shortcuts/pointer-intent/real-mouse-click";
import { type ShortcutRegistryId } from "@web/shortcuts/shortcuts.registry";
import { recordHandledShortcutInvocation } from "@web/shortcuts/tips/shortcut-telemetry";
import { mapsUrlForLocation } from "@web/views/Forms/EventForm/event-form-field-controls.util";
import { useDeleteEvent } from "@web/views/Forms/hooks/useDeleteEvent";
import { useDuplicateEvent } from "@web/views/Forms/hooks/useDuplicateEvent";
import { useSetEventColor } from "@web/views/Forms/hooks/useSetEventColor";

export interface ContextMenuAction {
  id: string;
  label: string;
  onClick: () => void;
  icon: React.ReactNode;
  keys?: string[];
  shortcutId: ShortcutRegistryId;
}

// Supplied by ContextMenu so each item can wire into floating-ui's roving-focus
// list navigation (arrow keys) and register its node in the shared listRef. The
// menu still renders standalone (e.g. in tests) without a provider, in which
// case items fall back to plain roving-free buttons.
interface ContextMenuNavContextValue {
  getItemProps: (
    userProps?: React.HTMLProps<HTMLElement>,
  ) => Record<string, unknown>;
  listRef: React.MutableRefObject<Array<HTMLElement | null>>;
  activeIndex: number | null;
}

export const ContextMenuNavContext =
  createContext<ContextMenuNavContextValue | null>(null);

export interface ContextMenuItemsActions {
  delete: () => void;
  duplicate: () => void;
  edit: () => void;
  setColor: (color: EventColorSlot | null) => void;
  toggleHidden: () => void;
}

interface ContextMenuItemsProps {
  event: GridEvent;
  close: () => void;
}

interface ContextMenuItemsViewProps extends ContextMenuItemsProps {
  actions: ContextMenuItemsActions;
}

const COLOR_OPTIONS: Array<EventColorSlot | null> = [
  null,
  ...EventColorSlotSchema.options,
];

const colorSwatchClassName =
  "h-5 w-5 shrink-0 cursor-pointer rounded-sm border border-transparent focus-visible:ring-2 focus-visible:ring-accent aria-checked:border-text aria-checked:outline aria-checked:outline-2 aria-checked:outline-offset-1 aria-checked:outline-text";

export function ContextMenuItemsView({
  actions,
  close,
  event,
}: ContextMenuItemsViewProps) {
  const calendarLookup = useCalendarLookup();
  // Read-only (unwritable calendar or busy content) events can be inspected
  // ("View" below opens the read-only form) but never mutated - Delete is
  // hidden entirely rather than merely disabled, since there's nothing
  // useful to click through to (packet 08 step 8).
  const isReadOnly = isEventReadOnly(
    calendarLookup,
    event.calendarId,
    event.isBusy ?? false,
  );
  const isHidden = useHiddenEventIds().has(event._id ?? "");
  const location = event.location?.trim();
  const firstLink = getEventLinks(event)[0]?.url;

  const menuActions: ContextMenuAction[] = [
    {
      id: "edit",
      label: isReadOnly ? "View" : "Edit",
      onClick: actions.edit,
      icon: <PenNib aria-hidden="true" size={20} />,
      keys: ["Enter"],
      shortcutId: "edit-open",
    },
    ...(location
      ? [
          {
            id: "open-location",
            label: "Open location",
            onClick: () => openExternalUrl(mapsUrlForLocation(location)),
            icon: <MapTrifold aria-hidden="true" size={20} />,
            keys: APP_SHORTCUT_BINDINGS.editOpenLocation.keycaps,
            shortcutId: "edit-open-location",
          } satisfies ContextMenuAction,
        ]
      : []),
    ...(firstLink
      ? [
          {
            id: "open-link",
            label: "Open link",
            onClick: () => openExternalUrl(firstLink),
            icon: <LinkSimple aria-hidden="true" size={20} />,
            keys: [...APP_SHORTCUT_BINDINGS.editOpenMeetingLink.keycaps],
            shortcutId: "edit-open-meeting-link",
          } satisfies ContextMenuAction,
        ]
      : []),
    {
      id: "duplicate",
      label: "Duplicate",
      onClick: actions.duplicate,
      icon: <Copy aria-hidden="true" size={20} />,
      keys: ["Mod", "D"],
      shortcutId: "edit-duplicate",
    },
    {
      id: "hide",
      label: isHidden ? "Show" : "Hide",
      keys: [HIDE_EVENT_LETTER],
      onClick: actions.toggleHidden,
      shortcutId: "edit-hide",
      icon: isHidden ? (
        <Eye aria-hidden="true" size={20} />
      ) : (
        <EyeSlash aria-hidden="true" size={20} />
      ),
    },
    ...(isReadOnly
      ? []
      : [
          {
            id: "delete",
            label: "Delete",
            onClick: actions.delete,
            icon: <Trash aria-hidden="true" size={20} />,
            keys: ["Delete"],
            shortcutId: "edit-delete",
          } satisfies ContextMenuAction,
        ]),
  ];

  // The grid card can be too short to show its time, so the menu repeats it
  // for a quick look without opening the form.
  const timeRange =
    !event.isAllDay && event.startDate && event.endDate
      ? getGridCardTimesLabel(event.startDate, event.endDate, event.timeZone)
      : null;

  const details = [
    { id: "time", text: timeRange, icon: Clock },
    { id: "location", text: location, icon: MapPin },
    {
      id: "description",
      text: descriptionToPlainText(event.description ?? ""),
      icon: TextAlignLeft,
      clamp: true,
    },
  ].flatMap(({ id, text, icon: Icon, clamp }) =>
    text
      ? [
          {
            id,
            text,
            clamp,
            icon: (
              <Icon aria-hidden="true" className="mt-px shrink-0" size={14} />
            ),
          },
        ]
      : [],
  );

  const nav = useContext(ContextMenuNavContext);
  const selectedColor = event.color ?? null;
  const pickColor = (color: EventColorSlot | null) => {
    actions.setColor(color);
    close();
  };

  return (
    // role="none" keeps the menu -> menuitem ownership valid across this
    // container. Escape ownership is registered via useFloatingLayer on
    // ContextMenu; the id remains a stable test/DOM anchor.
    <div
      id={ID_CONTEXT_MENU_ITEMS}
      role="none"
      onKeyDown={(keyEvent) => {
        // Color pick keys work from anywhere in the menu, so the chips
        // shown on each swatch are usable right after Space opens it.
        const pickIndex = isReadOnly ? null : digitPickIndex(keyEvent);
        const pickedColor =
          pickIndex === null ? undefined : COLOR_OPTIONS[pickIndex];
        if (pickedColor !== undefined) {
          keyEvent.preventDefault();
          keyEvent.stopPropagation();
          pickColor(pickedColor);
          recordHandledShortcutInvocation("edit-pick-by-number");
          return;
        }
        if (!isBareLetterKey(keyEvent.nativeEvent, HIDE_EVENT_LETTER)) {
          return;
        }
        keyEvent.preventDefault();
        keyEvent.stopPropagation();
        actions.toggleHidden();
        close();
      }}
    >
      {details.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-1 border-border border-b px-3 py-2 text-text-muted text-xs">
          {details.map(({ id, icon, text, clamp }) => (
            <li key={id} className="flex items-start gap-2">
              {icon}
              <span
                className={`min-w-0 break-words ${clamp ? "line-clamp-2" : ""}`}
              >
                {text}
              </span>
            </li>
          ))}
        </ul>
      )}
      {menuActions.map((item, index) => {
        const select = (clickEvent: React.MouseEvent) => {
          item.onClick();
          close();
          if (isRealMouseClick(clickEvent) && item.keys) {
            pulseClickTaughtShortcut(item.shortcutId, {
              message:
                item.id === "open-location"
                  ? "In event details, press {0} to open the location."
                  : "On a focused event, press {0}.",
              keys: [item.keys],
              shortcutKey: item.keys,
            });
          }
        };
        const itemProps = nav
          ? nav.getItemProps({
              onClick: select,
              onKeyDown: (keyEvent) => {
                if (keyEvent.key === " " && keyEvent.repeat) {
                  keyEvent.preventDefault();
                  keyEvent.stopPropagation();
                }
              },
            })
          : { onClick: select };
        return (
          <button
            className="c-context-menu-item cursor-pointer"
            key={item.id}
            type="button"
            role="menuitem"
            ref={(node) => {
              if (nav) nav.listRef.current[index] = node;
            }}
            tabIndex={nav ? (nav.activeIndex === index ? 0 : -1) : undefined}
            {...itemProps}
          >
            {item.icon}
            <span className="text-l">{item.label}</span>
            {item.keys && <ShortcutKeys keys={item.keys} className="ml-auto" />}
          </button>
        );
      })}
      {!isReadOnly && (
        <fieldset className="m-0 min-w-0 border-border border-t px-3 py-2">
          <legend className="sr-only">Event color</legend>
          <div className="grid grid-cols-6 gap-1.5">
            {COLOR_OPTIONS.map((slot, colorIndex) => {
              const index = menuActions.length + colorIndex;
              const label = eventColorLabel(slot);
              const checked = selectedColor === slot;
              const select = (clickEvent: React.MouseEvent) => {
                pickColor(slot);
                const key = PICK_KEY_LABELS[colorIndex];
                if (key && isRealMouseClick(clickEvent)) {
                  pulseClickTaughtShortcut("edit-pick-by-number", {
                    message: "In the event menu, press {0} for this color.",
                    keys: [[key]],
                    shortcutKey: key,
                  });
                }
              };
              const itemProps = nav
                ? nav.getItemProps({ onClick: select })
                : { onClick: select };
              return (
                <span key={label} className="group relative inline-flex w-fit">
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={checked}
                    aria-label={label}
                    className={
                      slot === null
                        ? `${colorSwatchClassName} border-border bg-bg-primary`
                        : colorSwatchClassName
                    }
                    style={
                      slot === null
                        ? undefined
                        : { backgroundColor: EVENT_COLOR_SLOT_HEX[slot] }
                    }
                    ref={(node) => {
                      if (nav) nav.listRef.current[index] = node;
                    }}
                    tabIndex={
                      nav ? (nav.activeIndex === index ? 0 : -1) : undefined
                    }
                    {...itemProps}
                  />
                  <span className="c-context-tooltip" role="tooltip">
                    {label}
                  </span>
                  {PICK_KEY_LABELS[colorIndex] && (
                    <span
                      aria-hidden
                      className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-sm bg-bg-primary/70 font-semibold text-[10px] text-text"
                    >
                      {PICK_KEY_LABELS[colorIndex]}
                    </span>
                  )}
                </span>
              );
            })}
          </div>
        </fieldset>
      )}
    </div>
  );
}

export function ContextMenuItems({ event, close }: ContextMenuItemsProps) {
  const eventId = event._id ?? "";
  const deleteEvent = useDeleteEvent(eventId);
  const duplicateEvent = useDuplicateEvent(eventId);
  const setEventColor = useSetEventColor(eventId);
  const toggleEventHidden = useToggleEventHidden().toggleEventHidden;

  const menuActions: ContextMenuItemsActions = {
    delete: () => {
      deleteEvent();
    },
    duplicate: () => {
      duplicateEvent();
    },
    // Right-click seeds gridDraft with the form closed; Edit opens it.
    edit: () => {
      draftActions.setFormOpen(true);
    },
    setColor: (color) => {
      setEventColor(color);
    },
    toggleHidden: () => {
      toggleEventHidden(eventId);
      draftActions.discard();
    },
  };

  return (
    <ContextMenuItemsView actions={menuActions} close={close} event={event} />
  );
}
