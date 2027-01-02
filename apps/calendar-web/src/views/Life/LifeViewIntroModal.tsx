import { useEffect, useRef } from "react";
import { useIsTouchDevice } from "@web/common/hooks/useIsTouchDevice";
import { OverlayPanel } from "@web/components/OverlayPanel/OverlayPanel";
import { ShortcutKeys } from "@web/components/Shortcuts/ShortcutKeys";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@web/components/Tooltip/Tooltip";
import { PixelPirate } from "@web/components/WelcomeModal/PixelPirate";
import { LifeBirthDatePrompt } from "@web/views/Life/LifeBirthDatePrompt";
import {
  LIFE_VIEW_INTRO_BODY,
  LIFE_VIEW_INTRO_PRIMARY_LABEL,
  LIFE_VIEW_INTRO_QUOTE,
  LIFE_VIEW_INTRO_TITLE,
} from "@web/views/Life/life-view-intro.util";
import { type LifeViewIntroState } from "@web/views/Life/useLifeViewIntro";

type LifeViewIntroModalProps = Pick<
  LifeViewIntroState,
  "mounted" | "closing" | "dismiss"
> & {
  /** Set when there is no birth date yet: the dialog asks for one. */
  birthDatePrompt?: {
    today: Date;
    onSubmit: (date: Date) => void;
    /** Escape without a birth date leaves Life instead of showing an empty grid. */
    onLeave: () => void;
  };
};

export function LifeViewIntroModal({
  mounted,
  closing,
  dismiss,
  birthDatePrompt: currentPrompt,
}: LifeViewIntroModalProps) {
  // Saving the birth date clears the prompt; keep it on screen while closing.
  const promptRef = useRef(currentPrompt);
  if (!closing) promptRef.current = currentPrompt;
  const birthDatePrompt = promptRef.current;
  const isTouch = useIsTouchDevice();
  const primaryRef = useRef<HTMLButtonElement>(null);
  const birthDateRef = useRef<HTMLInputElement>(null);
  const initialFocusRef = birthDatePrompt ? birthDateRef : primaryRef;

  useEffect(() => {
    if (!mounted) return;
    initialFocusRef.current?.focus();
  }, [mounted, initialFocusRef]);

  if (!mounted) return null;

  return (
    <OverlayPanel
      align="start"
      ariaLabel={LIFE_VIEW_INTRO_TITLE}
      // Keep the grid readable behind the dialog so newcomers see what waits.
      backdropClassName="overflow-y-auto py-8 bg-background/40! backdrop-blur-none!"
      closing={closing}
      initialFocusRef={initialFocusRef}
      onDismiss={birthDatePrompt?.onLeave ?? (() => dismiss("escape"))}
      panelClassName="max-w-full gap-4 border border-border bg-surface text-text shadow-xl"
      widthClassName="w-120"
    >
      <div className="flex w-full flex-col gap-6">
        <Tooltip placement="right">
          <TooltipTrigger asChild>
            <button
              aria-label="A quote from Oliver Burkeman"
              type="button"
              className="w-fit cursor-help rounded-sm focus-visible:outline-2 focus-visible:outline-accent"
            >
              <PixelPirate className="size-14" />
            </button>
          </TooltipTrigger>
          <TooltipContent className="max-w-60 font-normal">
            <blockquote>“{LIFE_VIEW_INTRO_QUOTE}”</blockquote>
            <p className="mt-1 text-text-muted">Oliver Burkeman</p>
          </TooltipContent>
        </Tooltip>
        <div className="flex w-full flex-col gap-2">
          <h1 className="font-medium text-2xl text-text leading-tight">
            {LIFE_VIEW_INTRO_TITLE}
          </h1>
          <p className="text-text-muted">{LIFE_VIEW_INTRO_BODY}</p>
        </div>
        {birthDatePrompt ? (
          <LifeBirthDatePrompt
            inputRef={birthDateRef}
            today={birthDatePrompt.today}
            onSubmit={(date) => {
              birthDatePrompt.onSubmit(date);
              dismiss("primary");
            }}
          />
        ) : (
          <button
            className="c-button c-button-primary c-button-elevated inline-flex h-10 w-full items-center justify-center rounded-xs"
            onClick={() => dismiss("primary")}
            ref={primaryRef}
            type="button"
          >
            {LIFE_VIEW_INTRO_PRIMARY_LABEL}
            {isTouch ? null : <ShortcutKeys className="ml-2" keys="Enter" />}
          </button>
        )}
      </div>
    </OverlayPanel>
  );
}
