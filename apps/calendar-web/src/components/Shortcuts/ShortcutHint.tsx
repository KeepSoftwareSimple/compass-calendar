import classNames from "classnames";
import { type ReactNode } from "react";

export function ShortcutHint({
  children,
  title,
  className = "",
  variant = "keycap",
  visible = true,
  reserveSpaceWhenHidden = true,
}: {
  children: ReactNode;
  title?: string;
  className?: string;
  variant?: "keycap" | "plain";
  /** When false, hides the chip (shortcuts stand down). */
  visible?: boolean;
  /** When visible is false, keep layout space (invisible) vs remove it (hidden). */
  reserveSpaceWhenHidden?: boolean;
}) {
  return (
    <span
      title={title}
      className={classNames(
        // A keycap on a phone is noise, as in ShortcutKeys: the shortcut
        // stays wired, only the chip hides on touch-first devices.
        variant === "keycap"
          ? "c-keycap pointer-coarse:hidden"
          : "inline-flex items-center text-text-muted text-xs",
        !visible && (reserveSpaceWhenHidden ? "invisible" : "hidden"),
        className,
      )}
      aria-hidden
    >
      {children}
    </span>
  );
}
