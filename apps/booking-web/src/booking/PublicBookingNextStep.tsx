/**
 * The host's next step after booking (an intake form, a payment link). Opens
 * in a new tab with no referrer, so the confirmation stays put and its
 * `?token=` never reaches the other site.
 */
export function PublicBookingNextStep({
  hostDisplayName,
  url,
}: Readonly<{ hostDisplayName: string; url: string }>) {
  const host = URL.parse(url)?.hostname;
  if (!host) return null;

  return (
    <div className="flex flex-col items-start gap-2 rounded-md border border-border bg-surface-panel px-3 py-3 text-sm text-text">
      <p>{hostDisplayName} has one more step for you.</p>
      <a
        className="c-button c-button-primary"
        href={url}
        rel="noopener noreferrer"
        target="_blank"
      >
        Continue
      </a>
      <p className="text-text-muted">Opens {host}</p>
    </div>
  );
}
