import { ShuffleIcon } from "@phosphor-icons/react/dist/csr/Shuffle";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  clampLifespan,
  formatDateInputValue,
  getLifeVariationDescription,
  getRandomLifespan,
  LIFE_VARIATIONS,
  MAX_LIFESPAN,
  MIN_LIFESPAN,
} from "@core/life/life-math";
import { ID_LIFE_BIRTH_DATE } from "@web/common/constants/web.constants";
import { ArrowButton } from "@web/components/Button/ArrowButton";
import { NumberInput } from "@web/components/NumberInput/NumberInput";
import { TooltipWrapper } from "@web/components/Tooltip/TooltipWrapper";
import {
  selectPageJumpHintsVisible,
  usePageJumpHintStore,
} from "@web/shortcuts/page-jump/page-jump.store";
import {
  pageJumpAttrs,
  pageJumpChipAttrs,
} from "@web/shortcuts/page-jump/page-jump.targets";
import { LifeBirthDateField } from "@web/views/Life/LifeBirthDateField";
import { LifeQuote } from "./LifeQuote";
import { type LifePreferences } from "./life-preferences.storage";

interface LifeSidebarContentProps {
  autoFocusBirthDate: boolean;
  onCycleVariation: (direction: -1 | 1) => void;
  preferences: LifePreferences;
  onShuffleAge: () => void;
  summary: string;
  weekPreview?: ReactNode;
  today: Date;
  onPreferencesChange: (
    update: (current: LifePreferences) => LifePreferences,
  ) => void;
}

export function LifeSidebarContent({
  autoFocusBirthDate,
  onCycleVariation,
  preferences,
  onShuffleAge,
  summary,
  weekPreview,
  today,
  onPreferencesChange,
}: LifeSidebarContentProps) {
  const pageJumpHintsVisible = usePageJumpHintStore(selectPageJumpHintsVisible);
  const [isBirthDatePickerOpen, setIsBirthDatePickerOpen] = useState(false);
  const [lifespanInput, setLifespanInput] = useState(() =>
    String(preferences.lifespan),
  );
  const previousLifespanRef = useRef(preferences.lifespan);

  useEffect(() => {
    if (!autoFocusBirthDate) return;
    document.getElementById(ID_LIFE_BIRTH_DATE)?.focus();
  }, [autoFocusBirthDate]);

  useEffect(() => {
    if (previousLifespanRef.current !== preferences.lifespan) {
      setLifespanInput(String(preferences.lifespan));
      previousLifespanRef.current = preferences.lifespan;
    }
  }, [preferences.lifespan]);

  const minimumBirthDate = new Date(1900, 0, 1);
  const maximumBirthDate = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  );

  const commitBirthDate = (date: Date | null) => {
    if (!date) {
      onPreferencesChange((current) => ({ ...current, birthDate: "" }));
      setIsBirthDatePickerOpen(false);
      return;
    }
    if (date < minimumBirthDate || date > maximumBirthDate) return;

    const birthDateValue = formatDateInputValue(date);
    onPreferencesChange((current) => ({
      ...current,
      birthDate: birthDateValue,
      lifespan:
        current.variation === "random"
          ? getRandomLifespan(birthDateValue, today)
          : current.lifespan,
    }));
    setIsBirthDatePickerOpen(false);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col text-sm">
      {weekPreview}
      <section
        aria-label="Life settings"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: The settings can scroll independently of the agenda.
        tabIndex={0}
        className={`flex flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-5 pb-3 [scrollbar-color:var(--color-border-strong)_transparent] [scrollbar-width:thin] focus-visible:outline-2 focus-visible:outline-accent focus-visible:-outline-offset-2 ${weekPreview ? "min-h-[min(40%,12rem)] border-border border-t pt-3" : "min-h-0"}`}
      >
        <section
          aria-label="Life variation"
          className="flex shrink-0 flex-col gap-2 text-text-muted"
          {...pageJumpAttrs("life-variation")}
        >
          <div className="flex w-full items-center gap-1">
            <div className="flex min-w-0 items-center gap-1">
              <div
                className="flex shrink-0 items-center gap-1"
                {...pageJumpChipAttrs("life-variation", {
                  placement: "outside-trailing",
                })}
              >
                <TooltipWrapper
                  description="Previous life variation"
                  shortcut="J"
                >
                  <ArrowButton
                    direction="left"
                    label="Previous life variation in sidebar"
                    onClick={() => onCycleVariation(-1)}
                  />
                </TooltipWrapper>
                <TooltipWrapper description="Next life variation" shortcut="K">
                  <ArrowButton
                    direction="right"
                    label="Next life variation in sidebar"
                    onClick={() => onCycleVariation(1)}
                  />
                </TooltipWrapper>
              </div>
              <span
                aria-hidden
                className={
                  pageJumpHintsVisible
                    ? "inline-block w-7 shrink-0"
                    : "invisible inline-block w-7 shrink-0"
                }
              />
              <h2 className="min-w-0 font-semibold text-text">
                {LIFE_VARIATIONS[preferences.variation].label}
              </h2>
            </div>
          </div>
        </section>

        <section className="shrink-0">
          <p aria-live="polite" className="font-medium text-text" role="status">
            {summary}
          </p>
        </section>

        <section
          aria-label="Life details"
          className="flex shrink-0 flex-wrap items-start gap-x-4 gap-y-3"
          {...pageJumpAttrs("life-details")}
        >
          <div className="flex min-w-36 max-w-44 flex-1 flex-col gap-1 text-text-muted">
            <TooltipWrapper description="Saved to your account when signed in">
              <span className="flex h-6 cursor-help items-center">
                Date of birth
              </span>
            </TooltipWrapper>
            <div className="w-full" {...pageJumpChipAttrs("life-details")}>
              <LifeBirthDateField
                id={ID_LIFE_BIRTH_DATE}
                isOpen={isBirthDatePickerOpen}
                maxDate={maximumBirthDate}
                minDate={minimumBirthDate}
                onCalendarClose={() => setIsBirthDatePickerOpen(false)}
                onCalendarOpen={() => {
                  flushSync(() => setIsBirthDatePickerOpen(true));
                }}
                onCommit={commitBirthDate}
                storedBirthDate={preferences.birthDate}
                today={today}
              />
            </div>
          </div>

          <div className="flex shrink-0 flex-col gap-1 text-text-muted">
            <span className="flex items-center gap-1">
              Age of Death
              <TooltipWrapper description="Choose a random age">
                <button
                  aria-label="Shuffle life variation"
                  className="flex size-6 items-center justify-center rounded-full text-text-muted transition-colors hover:bg-surface-panel hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  onClick={onShuffleAge}
                  type="button"
                >
                  <ShuffleIcon aria-hidden="true" size={14} />
                </button>
              </TooltipWrapper>
            </span>
            <NumberInput
              ariaLabel="Age of Death"
              id="life-age-of-death"
              max={MAX_LIFESPAN}
              min={MIN_LIFESPAN}
              onChange={(value) => {
                setLifespanInput(value);
                if (!value) return;

                const parsed = Number(value);
                if (!Number.isFinite(parsed)) return;
                onPreferencesChange((current) => ({
                  ...current,
                  lifespan: clampLifespan(parsed),
                }));
              }}
              value={lifespanInput}
            />
          </div>
        </section>

        <div className="shrink-0 space-y-1 text-text-muted">
          <p>{getLifeVariationDescription(preferences.lifespan)}</p>
          <p>
            Each dot represents one week of your life, and each row represents
            one year.
          </p>
        </div>
        <LifeQuote />
      </section>
    </div>
  );
}
