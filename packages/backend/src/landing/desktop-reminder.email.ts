import { renderPlainEmail } from "@backend/email/email-layout";

/** The one email a phone visitor asks for from the landing page. */
export function renderDesktopReminderEmail(frontendUrl: string): {
  subject: string;
  html: string;
  text: string;
} {
  return renderPlainEmail({
    subject: "Your link to Compass Calendar",
    paragraphs: [
      "You asked for this link while you were on your phone. Compass is a calendar you run from your keyboard, so it is designed for a laptop or desktop.",
      "Open the link on your computer and press C to create your first event. No signup required.",
    ],
    cta: {
      label: "Open Compass",
      href: `${frontendUrl.replace(/\/+$/, "")}/week?utm_source=email&utm_medium=email&utm_campaign=desktop-reminder`,
    },
  });
}
