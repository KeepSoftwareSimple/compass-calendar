import { MinusIcon } from "@phosphor-icons/react/dist/csr/Minus";
import { PlusIcon } from "@phosphor-icons/react/dist/csr/Plus";
import classNames from "classnames";
import { type ChangeEvent, type InputHTMLAttributes } from "react";

type ExtraInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "id" | "max" | "min" | "onChange" | "type" | "value"
>;

interface NumberInputProps {
  /** Accessible name when no visible `<label htmlFor>` names the field. */
  ariaLabel?: string;
  /** Size of the whole control (default: the Life sidebar's chip). */
  className?: string;
  id: string;
  max?: number;
  min: number;
  onChange: (value: string) => void;
  value: string;
  /** Extra attributes for the `<input>` (aria-invalid, data hooks, ...). */
  inputProps?: ExtraInputProps;
}

const STEP_BUTTON_CLASS_NAME =
  "flex min-h-0 flex-1 items-center justify-center text-text-muted transition-colors hover:bg-surface-panel hover:text-text focus-visible:z-1 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent focus-visible:ring-inset";

/**
 * A number field with its own + and - buttons in place of the browser's
 * spinner, drawn as one bordered box like the landing pages' inputs.
 */
export function NumberInput({
  ariaLabel,
  className = "h-12 w-32",
  id,
  max = Number.POSITIVE_INFINITY,
  min,
  onChange,
  value,
  inputProps,
}: NumberInputProps) {
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    onChange(event.target.value);
  };

  const adjustValue = (delta: number) => {
    const current = Number(value);
    const next =
      value !== "" && Number.isFinite(current) ? current + delta : min;
    onChange(String(Math.min(max, Math.max(min, Math.round(next)))));
  };

  return (
    <div
      className={classNames(
        "flex overflow-hidden rounded-xs border border-border-strong bg-surface focus-within:ring-1 focus-within:ring-accent has-[[aria-invalid=true]]:border-error",
        className,
      )}
    >
      <input
        {...inputProps}
        aria-label={ariaLabel}
        className="c-number-input min-w-0 flex-1 bg-transparent px-3 text-sm text-text tabular-nums outline-none"
        id={id}
        inputMode="numeric"
        max={Number.isFinite(max) ? max : undefined}
        min={min}
        onChange={handleChange}
        type="number"
        value={value}
      />
      <div className="flex w-7 shrink-0 flex-col border-border-strong border-l">
        <button
          aria-label="Increase value"
          className={STEP_BUTTON_CLASS_NAME}
          onClick={() => adjustValue(1)}
          type="button"
        >
          <PlusIcon aria-hidden="true" size={12} weight="bold" />
        </button>
        <button
          aria-label="Decrease value"
          className={classNames(
            STEP_BUTTON_CLASS_NAME,
            "border-border-strong border-t",
          )}
          onClick={() => adjustValue(-1)}
          type="button"
        >
          <MinusIcon aria-hidden="true" size={12} weight="bold" />
        </button>
      </div>
    </div>
  );
}
