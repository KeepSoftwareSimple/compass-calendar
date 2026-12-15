import { MICROSOFT_GRAPH_BASE_URL } from "@sync/providers/microsoft/microsoft-http.constants";

const MICROSOFT_GRAPH_ORIGIN = "https://graph.microsoft.com";
const MICROSOFT_GRAPH_URL_BASE = MICROSOFT_GRAPH_BASE_URL.endsWith("/")
  ? MICROSOFT_GRAPH_BASE_URL
  : `${MICROSOFT_GRAPH_BASE_URL}/`;

export function resolveMicrosoftGraphRequestUrl(input: string): string {
  const candidate = new URL(input, MICROSOFT_GRAPH_URL_BASE);
  if (
    candidate.origin !== MICROSOFT_GRAPH_ORIGIN ||
    candidate.username !== "" ||
    candidate.password !== "" ||
    candidate.port !== ""
  ) {
    throw new Error(
      "Microsoft Graph requests must target https://graph.microsoft.com",
    );
  }
  return `${MICROSOFT_GRAPH_ORIGIN}${candidate.pathname}${candidate.search}${candidate.hash}`;
}
