/**
 * Replace any display name in `from` ("Name <a@b>" or "a@b") with
 * `displayName`. Host names are user input, so characters that would end the
 * name or start a header are dropped; an empty name leaves the bare address.
 */
export function withSenderDisplayName(
  from: string,
  displayName: string,
): string {
  const match = from.match(/<([^>]+)>/);
  const address = (match?.[1] ?? from).trim();
  const name = displayName
    .replace(/[<>"\\\r\n,;:@]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 64);
  return name ? `${name} <${address}>` : address;
}
