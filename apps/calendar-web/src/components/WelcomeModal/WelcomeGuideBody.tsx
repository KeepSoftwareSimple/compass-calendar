import { type ReactNode, useId } from "react";
import { useFaqDisclosure } from "./useFaqDisclosure";
import { useWelcomeJumpShortcuts } from "./useWelcomeJumpShortcuts";
import { WelcomeFaqList } from "./WelcomeFaqList";
import { WelcomeLinks } from "./WelcomeLinks";

/** The signed-in welcome guide: headline, FAQ, and footer links on one screen. */
export function WelcomeGuideBody({
  children,
  flashedKey,
}: {
  children?: ReactNode;
  flashedKey: string | null;
}) {
  const faqHintId = `${useId()}-faq-hint`;
  const faq = useFaqDisclosure();
  useWelcomeJumpShortcuts(faq.toggleAt);

  return (
    <>
      <div className="flex w-full flex-col gap-2">
        <h2 className="font-[VT323,monospace] text-4xl text-text leading-none">
          Get started with Compass
        </h2>
        <p className="text-text-muted">
          Click a time to add an event, or click an event to open it. Drag an
          event to move it. Shortcuts do the same things without reaching for
          your mouse, but you don't need them to get started.
        </p>
      </div>

      <WelcomeFaqList
        describedById={faqHintId}
        expanded={faq.expanded}
        flashedKey={flashedKey}
        onToggle={faq.toggle}
      />

      <p id={faqHintId} className="text-text-muted text-xs leading-relaxed">
        Tip: Press a number to open a question or a link.
      </p>
      {children}
      <WelcomeLinks flashedKey={flashedKey} />
    </>
  );
}
