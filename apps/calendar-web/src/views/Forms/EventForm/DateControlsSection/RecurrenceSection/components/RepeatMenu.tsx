import {
  useClick,
  useDismiss,
  useFloating,
  useInteractions,
  useListNavigation,
  useRole,
} from "@floating-ui/react";
import { CaretDown } from "@phosphor-icons/react/dist/csr/CaretDown";
import classNames from "classnames";
import { type KeyboardEvent, useId, useRef, useState } from "react";
import { Z_INDEX_FLOATING_MENU } from "@web/common/constants/web.constants";
import { RepeatIcon } from "@web/components/Icons/Repeat";
import { ShortcutHint } from "@web/components/Shortcuts/ShortcutHint";
import { TooltipWrapper } from "@web/components/Tooltip/TooltipWrapper";
import {
  digitPickIndex,
  PICK_KEY_LABELS,
} from "@web/shortcuts/digit-pick.util";
import { useFloatingLayer } from "@web/shortcuts/floating-layer";

export interface RepeatMenuOption {
  id: string;
  label: string;
}

export interface RepeatMenuProps {
  hasRecurrence: boolean;
  /** What the closed button shows, e.g. "Weekly on Wednesday". */
  label: string;
  options: readonly RepeatMenuOption[];
  selectedId: string;
  onSelect: (id: string) => void;
}

/**
 * The Repeat button and its list of choices ("Does not repeat", the presets
 * for the event's date, Custom). Same floating-ui listbox pattern as
 * CalendarSelect: Enter, Space or ArrowDown opens it, arrows move, Enter
 * picks, a digit picks that row directly, Escape closes. The button keeps
 * its "Repeat" name so Mod+E, R still lands here.
 */
export const RepeatMenu = ({
  hasRecurrence,
  label,
  options,
  selectedId,
  onSelect,
}: RepeatMenuProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const listRef = useRef<Array<HTMLElement | null>>([]);
  const layerId = useId();
  const listId = `repeat-menu-${layerId}`;
  useFloatingLayer(`repeatMenu:${layerId}`, isOpen);

  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.id === selectedId),
  );

  const { refs, context } = useFloating({
    open: isOpen,
    onOpenChange: (open) => {
      setIsOpen(open);
      if (open) {
        setActiveIndex(selectedIndex);
      } else {
        setActiveIndex(null);
        listRef.current = [];
      }
    },
  });

  const click = useClick(context);
  const dismiss = useDismiss(context);
  const role = useRole(context, { role: "listbox" });
  const listNavigation = useListNavigation(context, {
    listRef,
    activeIndex,
    onNavigate: setActiveIndex,
    loop: true,
  });

  const { getReferenceProps, getFloatingProps, getItemProps } = useInteractions(
    [click, dismiss, role, listNavigation],
  );

  const select = (option: RepeatMenuOption) => {
    setIsOpen(false);
    (refs.domReference.current as HTMLElement | null)?.focus();
    onSelect(option.id);
  };

  // Shared by the trigger and the list: focus can sit on the trigger for a
  // frame after opening (useListNavigation moves it asynchronously), so a
  // fast ArrowDown+Enter lands Enter on the button. Commit the active row
  // instead of letting the native click toggle the list closed.
  const onListKeyDown = (e: KeyboardEvent<Element>) => {
    if (!isOpen) return;

    const pickIndex = digitPickIndex(e);
    const picked = pickIndex === null ? undefined : options[pickIndex];
    if (picked) {
      e.preventDefault();
      e.stopPropagation();
      select(picked);
      return;
    }

    if (activeIndex !== null && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      e.stopPropagation();
      const option = options[activeIndex];
      if (option) select(option);
    }
  };

  return (
    <div className="relative mb-1 flex w-full basis-full items-center gap-2 p-0">
      <TooltipWrapper
        description="Repeat"
        shortcut={["Mod+E", "R"]}
        shortcutId="edit-focus-recurrence"
      >
        <button
          ref={refs.setReference}
          {...getReferenceProps({ onKeyDown: onListKeyDown })}
          className="c-recurrence-toggle"
          aria-label="Repeat"
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-controls={isOpen ? listId : undefined}
          data-repeat={hasRecurrence}
          type="button"
        >
          <RepeatIcon size={18} />
          <span>{label}</span>
          <CaretDown aria-hidden size={12} />
        </button>
      </TooltipWrapper>

      {isOpen && (
        <div
          ref={refs.setFloating}
          {...getFloatingProps({ onKeyDown: onListKeyDown })}
          id={listId}
          aria-label="Repeat"
          className="absolute top-full left-0 mt-1 box-border min-w-56 overflow-hidden rounded border border-border bg-surface py-1 shadow-lg"
          role="listbox"
          style={{ zIndex: Z_INDEX_FLOATING_MENU }}
        >
          {options.map((option, index) => {
            const isSelected = option.id === selectedId;
            const isActive = activeIndex === index;

            return (
              <div
                key={option.id}
                ref={(node) => {
                  listRef.current[index] = node;
                }}
                {...getItemProps({
                  onClick: () => select(option),
                  active: isActive,
                })}
                role="option"
                aria-selected={isSelected}
                tabIndex={isActive ? 0 : -1}
                className={classNames(
                  "flex w-full cursor-pointer items-center gap-2 px-3 py-1.5 text-left text-m transition-colors",
                  isSelected ? "text-accent" : "text-text",
                  isActive ? "bg-text/10" : "hover:bg-text/10",
                )}
              >
                <span className="flex-1 whitespace-nowrap">{option.label}</span>
                {index < PICK_KEY_LABELS.length && (
                  <ShortcutHint className="shrink-0">
                    {PICK_KEY_LABELS[index]}
                  </ShortcutHint>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
