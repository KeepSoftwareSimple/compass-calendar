import { useDateFavicon } from "./useDateFavicon";
import { useDocumentTitle } from "./useDocumentTitle";

/** Headless mount for the live browser tab title and date favicon. */
export function DocumentTitle() {
  useDocumentTitle();
  useDateFavicon();
  return null;
}
