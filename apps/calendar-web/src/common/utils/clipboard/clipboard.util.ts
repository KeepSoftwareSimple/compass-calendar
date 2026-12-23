/**
 * Copy text, reporting whether it landed.
 *
 * `navigator.clipboard.writeText` rejects on a denied permission or a
 * non-secure context, and it is absent entirely in some environments. Callers
 * used to invoke it directly with no `.catch()`, so a refusal surfaced as an
 * unhandled rejection and left the UI claiming nothing had happened.
 *
 * Note for callers that copy after an await: Safari ends the user-gesture
 * chain at the first await, so a copy that follows a network round trip can
 * fail there even with permission granted. Always leave a manual path.
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    // Not `clipboard?.writeText(...)`: optional chaining yields undefined,
    // which awaits successfully and would report a copy that never happened.
    if (!navigator.clipboard) return false;
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * Copy text that is still being made, such as a message that waits on a
 * network call. Where the browser takes a pending ClipboardItem, the write
 * starts inside the click or key press, so Safari keeps the user gesture.
 * Elsewhere it waits for the text and falls back to `copyText`.
 */
export async function copyTextFrom(text: Promise<string>): Promise<boolean> {
  const canWritePending =
    typeof ClipboardItem !== "undefined" &&
    typeof navigator.clipboard?.write === "function";
  if (canWritePending) {
    try {
      const item = new ClipboardItem({
        "text/plain": text.then(
          (value) => new Blob([value], { type: "text/plain" }),
        ),
      });
      await navigator.clipboard.write([item]);
      return true;
    } catch {
      // Fall through to the plain write.
    }
  }
  return copyText(await text);
}
