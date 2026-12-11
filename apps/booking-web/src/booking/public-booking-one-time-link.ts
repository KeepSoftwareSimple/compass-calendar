/**
 * The one-time link (`?once=`) a guest opened, by page slug. The guest flow
 * records it from the URL; the API client sends it with that page's page,
 * slots, and booking requests, so the query layer needs no extra argument.
 */
const tokensBySlug = new Map<string, string>();

export const rememberOneTimeToken = (slug: string, token?: string) => {
  if (token) {
    tokensBySlug.set(slug, token);
  } else {
    tokensBySlug.delete(slug);
  }
};

export const oneTimeTokenFor = (slug: string): string | undefined =>
  tokensBySlug.get(slug);
