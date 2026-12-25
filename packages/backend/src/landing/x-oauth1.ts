import { createHmac, randomBytes } from "node:crypto";

export interface XOAuth1Keys {
  apiKey: string;
  apiSecret: string;
  accessToken: string;
  accessTokenSecret: string;
}

// RFC 3986 encoding, which OAuth 1.0a signs with.
const encode = (value: string) =>
  encodeURIComponent(value).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );

/**
 * The Authorization header for one X API request, signed as the account that
 * owns the developer app (OAuth 1.0a, HMAC-SHA1). `params` are the query or
 * form parameters of the request; they are signed but not added to the header.
 */
export function xOAuth1Header(
  method: string,
  url: string,
  params: Record<string, string>,
  keys: XOAuth1Keys,
  nonce = randomBytes(16).toString("hex"),
  timestamp = Math.floor(Date.now() / 1000).toString(),
): string {
  const oauth: Record<string, string> = {
    oauth_consumer_key: keys.apiKey,
    oauth_nonce: nonce,
    oauth_signature_method: "HMAC-SHA1",
    oauth_timestamp: timestamp,
    oauth_token: keys.accessToken,
    oauth_version: "1.0",
  };
  const byKeyThenValue = (x: [string, string], y: [string, string]) =>
    x[0] === y[0] ? (x[1] < y[1] ? -1 : 1) : x[0] < y[0] ? -1 : 1;
  const paramString = Object.entries({ ...params, ...oauth })
    .map(([key, value]): [string, string] => [encode(key), encode(value)])
    .sort(byKeyThenValue)
    .map(([key, value]) => `${key}=${value}`)
    .join("&");
  const base = [method.toUpperCase(), encode(url), encode(paramString)].join(
    "&",
  );
  const signingKey = `${encode(keys.apiSecret)}&${encode(keys.accessTokenSecret)}`;
  oauth["oauth_signature"] = createHmac("sha1", signingKey)
    .update(base)
    .digest("base64");
  return `OAuth ${Object.entries(oauth)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([key, value]) => `${encode(key)}="${encode(value)}"`)
    .join(", ")}`;
}
