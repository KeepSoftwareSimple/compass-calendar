import classNames from "classnames";
import { type ReactNode } from "react";
import {
  keyTokensFromLabel,
  useKeysHeld,
} from "@web/shortcuts/held-keys.store";

const NO_KEYS: string[] = [];

export function ShortcutHint({
  children,
  title,
  className = "",
  variant = "keycap",
  visible = true,
  reserveSpaceWhenHidden = true,
  keys,
}: {
  children: ReactNode;
  title?: string;
  className?: string;
  variant?: "keycap" | "plain";
  /** When false, hides the chip (shortcuts stand down). */
  visible?: boolean;
  /** When visible is false, keep layout space (invisible) vs remove it (hidden). */
  reserveSpaceWhenHidden?: boolean;
  /** Keys this chip stands for, so it lights up while they are held.
   * Defaults to the chip's text (`"Esc"`, `"⇧ C"`). */
  keys?: string[];
}) {
  const tokens =
    keys ??
    (typeof children === "string" || typeof children === "number"
      ? keyTokensFromLabel(String(children))
      : NO_KEYS);
  // Light the chip on keydown, so the user sees what releasing will run.
  const held = useKeysHeld(variant === "keycap" ? tokens : NO_KEYS);

  return (
    <span
      title={title}
      className={classNames(
        // A keycap on a phone is noise, as in ShortcutKeys: the shortcut
        // stays wired, only the chip hides on touch-first devices.
        variant === "keycap"
          ? "c-keycap pointer-coarse:hidden"
          : "inline-flex items-center text-text-muted text-xs",
        held && "c-keycap-held",
        !visible && (reserveSpaceWhenHidden ? "invisible" : "hidden"),
        className,
      )}
      aria-hidden
    >
      {children}
    </span>
  );
}
