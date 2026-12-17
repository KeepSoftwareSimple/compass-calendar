import classNames from "classnames";
import type React from "react";
import { type ReactNode, type Ref } from "react";
import { ShortcutHint } from "@web/components/Shortcuts/ShortcutHint";

export type AuthChoiceButtonProps = {
  onClick: () => void;
  disabled?: boolean;
  /** Marks the button busy. Paired with `data-busy` so callers that keep it
      enabled (to hold focus) can still make clicks inert. */
  busy?: boolean;
  label: string;
  shortcutKey?: string;
  showShortcutKey?: boolean;
  /** Extra classes for the shortcut chip, e.g. to reveal it only on hover. */
  shortcutClassName?: string;
  className?: string;
  style?: React.CSSProperties;
  ref?: Ref<HTMLButtonElement>;
};

/**
 * The white, outlined pill shared by every "Continue with …" choice in the
 * auth forms: a leading icon, the label, and an optional shortcut chip.
 */
export const AuthChoiceButton = ({
  icon,
  onClick,
  disabled,
  busy,
  label,
  shortcutKey,
  showShortcutKey = true,
  shortcutClassName,
  className,
  style,
  ref,
}: AuthChoiceButtonProps & { icon: ReactNode }) => {
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-busy={busy || undefined}
      data-busy={busy ? "" : undefined}
      aria-label={label}
      className={classNames(
        "group inline-flex h-10 w-full items-center justify-center gap-2.5 whitespace-nowrap rounded-full border border-[#1f1f1f] bg-[#fff] px-3 font-medium text-[#1f1f1f] text-sm transition-[background-color,box-shadow,transform] duration-200",
        disabled
          ? "cursor-not-allowed opacity-60"
          : "c-button-elevated cursor-pointer hover:bg-[#f8f8f8]",
        className,
      )}
      style={{
        fontFamily: "'Roboto', sans-serif",
        ...style,
      }}
    >
      {icon}
      <span>{label}</span>
      {shortcutKey ? (
        <ShortcutHint
          className={classNames("shrink-0", shortcutClassName)}
          visible={showShortcutKey}
        >
          {shortcutKey}
        </ShortcutHint>
      ) : null}
    </button>
  );
};
