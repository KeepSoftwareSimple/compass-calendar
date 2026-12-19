import { escapeHtml } from "@core/util/escape-html.util";
import { type WelcomeEmailContentEntry } from "@backend/email/welcome-sequence.content";

const UTM_PARAMS = "utm_source=email&utm_medium=email&utm_campaign=welcome";

export function appendWelcomeEmailUtm(href: string, stepKey: string): string {
  const separator = href.includes("?") ? "&" : "?";
  return `${href}${separator}${UTM_PARAMS}&utm_content=${encodeURIComponent(stepKey)}`;
}

export type WelcomeEmailUnsubscribe = {
  httpsUrl: string;
  listUnsubscribeHeader: string;
};

const FONT = "font-family:Arial, Helvetica, sans-serif;color:#000000";
const paragraph = (inner: string, size = 16, line = 24, top = 0) =>
  `<p style="margin:${top}px 0 16px;${FONT};font-size:${size}px;line-height:${line}px;">${inner}</p>`;
const link = (href: string, label: string) =>
  `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" style="${FONT};text-decoration:underline;">${escapeHtml(label)}</a>`;

export type PlainEmailContent = {
  subject: string;
  paragraphs: readonly string[];
  /** Final href, already tagged with any UTM params. */
  cta?: { label: string; href: string };
  actionLinks?: readonly { label: string; href: string }[];
  /** Footer opt-out link. Label defaults to "Unsubscribe". */
  unsubscribe?: { httpsUrl: string; label?: string };
  firstName?: string;
  /** Closing line. Defaults to Tyler; guest emails sign as Compass. */
  signOff?: string;
};

/**
 * The one HTML layout for every email Compass sends. Plain and personal, to
 * match the hosted Resend templates: a greeting, paragraphs, an optional
 * underlined link, and Tyler's sign-off. No headings, buttons, cards, or
 * background colors, so it reads like a person wrote it. When a paragraph
 * already says the CTA label, the link goes there instead of on a line of its
 * own. `bun lint` (rule email-layout) rejects HTML documents built elsewhere.
 */
export function renderPlainEmail(content: PlainEmailContent): {
  subject: string;
  html: string;
  text: string;
} {
  const { cta, unsubscribe } = content;
  const signOff = content.signOff ?? "Tyler";
  const greeting = `Hey ${content.firstName?.trim() || "there"},`;
  const inline = cta && content.paragraphs.some((p) => p.includes(cta.label));
  const unsubscribeLabel = unsubscribe?.label ?? "Unsubscribe";

  const html = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(content.subject)}</title>
  </head>
  <body style="margin:0;padding:16px;background:#ffffff;">
    <div style="max-width:600px;">
      ${[
        paragraph(escapeHtml(greeting)),
        ...content.paragraphs.map((p) =>
          paragraph(
            cta
              ? escapeHtml(p).replace(
                  escapeHtml(cta.label),
                  link(cta.href, cta.label),
                )
              : escapeHtml(p),
          ),
        ),
        ...(cta && !inline ? [paragraph(link(cta.href, cta.label))] : []),
        ...(content.actionLinks ?? []).map(({ href, label }) =>
          paragraph(link(href, label)),
        ),
        paragraph(escapeHtml(signOff)),
        ...(unsubscribe
          ? [
              paragraph(
                link(unsubscribe.httpsUrl, unsubscribeLabel),
                14,
                20,
                24,
              ),
            ]
          : []),
      ].join("\n      ")}
    </div>
  </body>
</html>`;

  const text = [
    greeting,
    ...content.paragraphs.map((p) =>
      cta ? p.replace(cta.label, `${cta.label} (${cta.href})`) : p,
    ),
    ...(cta && !inline ? [`${cta.label}: ${cta.href}`] : []),
    ...(content.actionLinks ?? []).map(
      ({ href, label }) => `${label}: ${href}`,
    ),
    signOff,
    ...(unsubscribe ? [`${unsubscribeLabel}: ${unsubscribe.httpsUrl}`] : []),
  ].join("\n\n");

  return { subject: content.subject, html, text };
}

/** Welcome-sequence wrapper: tags the CTA with welcome UTM params. */
export function renderWelcomeEmail(
  stepKey: string,
  content: Pick<WelcomeEmailContentEntry, "subject" | "paragraphs"> &
    Partial<Pick<WelcomeEmailContentEntry, "cta">>,
  unsubscribe?: WelcomeEmailUnsubscribe,
  firstName?: string,
): { subject: string; html: string; text: string } {
  return renderPlainEmail({
    subject: content.subject,
    paragraphs: content.paragraphs,
    cta: content.cta && {
      label: content.cta.label,
      href: appendWelcomeEmailUtm(content.cta.href, stepKey),
    },
    unsubscribe,
    firstName,
  });
}

export function extractLinksFromRenderedEmail(
  html: string,
  text: string,
): string[] {
  const hrefMatches = [...html.matchAll(/href="([^"]+)"/g)].map(
    (match) => match[1] ?? "",
  );
  const textUrlMatches = [...text.matchAll(/https?:\/\/[^\s]+/g)].map(
    (match) => match[0] ?? "",
  );
  return [...hrefMatches, ...textUrlMatches];
}
