/**
 * Renders an event's title as typed. Compass lets events stay untitled so
 * people can timeblock and color them without naming them, so a blank title
 * shows nothing on screen. Screen readers still get a name.
 */
export function EventTitleText({
  title,
}: {
  title: string | null | undefined;
}) {
  if (title?.trim()) return <>{title}</>;
  return <span className="sr-only">Untitled event</span>;
}
