import { useCallback } from "react";
import { RepeatIcon } from "@web/components/Icons/Repeat";
import { TooltipWrapper } from "@web/components/Tooltip/TooltipWrapper";

export interface RecurrenceToggleProps {
  disabled?: boolean;
  disabledMessage?: string;
  hasRecurrence: boolean;
  toggleRecurrence: () => void;
}

export const RecurrenceToggle = ({
  disabled = false,
  disabledMessage,
  hasRecurrence,
  toggleRecurrence,
}: RecurrenceToggleProps) => {
  const onToggle = useCallback(() => {
    if (disabled) return;
    toggleRecurrence();
  }, [disabled, toggleRecurrence]);

  const toggle = (
    <button
      className="c-recurrence-toggle"
      aria-disabled={disabled || undefined}
      aria-label="Repeat"
      data-repeat={hasRecurrence}
      data-disabled={disabled}
      onClick={onToggle}
      type="button"
    >
      <RepeatIcon size={18} />
      <span>Repeat</span>
    </button>
  );

  const withShortcut =
    disabled || disabledMessage ? (
      toggle
    ) : (
      <TooltipWrapper
        description="Recurrence"
        shortcut={["Mod+E", "R"]}
        shortcutId="edit-focus-recurrence"
      >
        {toggle}
      </TooltipWrapper>
    );

  return (
    <div className="mb-1 flex w-full basis-full items-center gap-2 p-0">
      {disabled && disabledMessage ? (
        <TooltipWrapper description={disabledMessage}>
          {withShortcut}
        </TooltipWrapper>
      ) : (
        withShortcut
      )}
    </div>
  );
};
