import { z } from "zod/v4";

const ZOOM_OAUTH_BASE = "https://zoom.us/oauth";
const ZOOM_API_BASE = "https://api.zoom.us/v2";

export interface ZoomAppCredentials {
  clientId: string;
  clientSecret: string;
}

export interface ZoomTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
}

export interface ZoomMeetingTime {
  start: Date;
  durationMinutes: number;
  timeZone: string;
}

/** A non-2xx answer from Zoom. `status` lets callers tell a dead grant apart. */
export class ZoomApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ZoomApiError";
  }
}

const TokenResponseSchema = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1),
  expires_in: z.number().positive(),
});

const MeResponseSchema = z.object({
  id: z.string().min(1),
  email: z.string().nullish(),
});

const MeetingResponseSchema = z.object({
  id: z.union([z.number(), z.string()]),
  join_url: z.url(),
});

const basicAuth = ({ clientId, clientSecret }: ZoomAppCredentials) =>
  `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`;

const failure = async (response: Response, what: string) => {
  // Zoom's error bodies hold a code and a message, never a token. Keep a
  // short slice for the logs.
  const body = (await response.text().catch(() => "")).slice(0, 200);
  return new ZoomApiError(
    response.status,
    `Zoom ${what} failed (${response.status}) ${body}`.trim(),
  );
};

const tokenRequest = async (
  credentials: ZoomAppCredentials,
  params: Record<string, string>,
): Promise<ZoomTokens> => {
  const response = await fetch(`${ZOOM_OAUTH_BASE}/token`, {
    method: "POST",
    headers: {
      Authorization: basicAuth(credentials),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(params).toString(),
  });
  if (!response.ok) {
    throw await failure(response, "token request");
  }
  const parsed = TokenResponseSchema.parse(await response.json());
  return {
    accessToken: parsed.access_token,
    refreshToken: parsed.refresh_token,
    expiresAt: new Date(Date.now() + parsed.expires_in * 1000),
  };
};

const apiRequest = async (
  accessToken: string,
  method: string,
  path: string,
  what: string,
  body?: unknown,
): Promise<Response> => {
  const response = await fetch(`${ZOOM_API_BASE}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) {
    throw await failure(response, what);
  }
  return response;
};

// Zoom reads a start_time without an offset in `timezone`; sending UTC with
// a Z avoids any doubt, and `timezone` only sets what Zoom shows the host.
const meetingTimeBody = (time: ZoomMeetingTime) => ({
  start_time: time.start.toISOString().replace(/\.\d{3}Z$/, "Z"),
  duration: time.durationMinutes,
  timezone: time.timeZone,
});

export const zoomClient = {
  authorizeUrl(
    credentials: ZoomAppCredentials,
    redirectUri: string,
    state: string,
  ): string {
    const params = new URLSearchParams({
      response_type: "code",
      client_id: credentials.clientId,
      redirect_uri: redirectUri,
      state,
    });
    return `${ZOOM_OAUTH_BASE}/authorize?${params.toString()}`;
  },

  exchangeCode(
    credentials: ZoomAppCredentials,
    code: string,
    redirectUri: string,
  ): Promise<ZoomTokens> {
    return tokenRequest(credentials, {
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
    });
  },

  refresh(
    credentials: ZoomAppCredentials,
    refreshToken: string,
  ): Promise<ZoomTokens> {
    return tokenRequest(credentials, {
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    });
  },

  async revoke(credentials: ZoomAppCredentials, token: string): Promise<void> {
    const response = await fetch(`${ZOOM_OAUTH_BASE}/revoke`, {
      method: "POST",
      headers: {
        Authorization: basicAuth(credentials),
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ token }).toString(),
    });
    if (!response.ok) {
      throw await failure(response, "revoke");
    }
  },

  async getMe(accessToken: string): Promise<{ id: string; email: string }> {
    const response = await apiRequest(
      accessToken,
      "GET",
      "/users/me",
      "user lookup",
    );
    const me = MeResponseSchema.parse(await response.json());
    return { id: me.id, email: me.email ?? "" };
  },

  async createMeeting(
    accessToken: string,
    input: ZoomMeetingTime & { topic: string },
  ): Promise<{ meetingId: string; joinUrl: string }> {
    const response = await apiRequest(
      accessToken,
      "POST",
      "/users/me/meetings",
      "meeting create",
      { topic: input.topic.slice(0, 200), type: 2, ...meetingTimeBody(input) },
    );
    const meeting = MeetingResponseSchema.parse(await response.json());
    return { meetingId: String(meeting.id), joinUrl: meeting.join_url };
  },

  async updateMeeting(
    accessToken: string,
    meetingId: string,
    time: ZoomMeetingTime,
  ): Promise<void> {
    await apiRequest(
      accessToken,
      "PATCH",
      `/meetings/${encodeURIComponent(meetingId)}`,
      "meeting update",
      meetingTimeBody(time),
    );
  },

  async deleteMeeting(accessToken: string, meetingId: string): Promise<void> {
    try {
      await apiRequest(
        accessToken,
        "DELETE",
        `/meetings/${encodeURIComponent(meetingId)}`,
        "meeting delete",
      );
    } catch (error) {
      // Already gone (the host deleted it in Zoom): nothing left to do.
      if (error instanceof ZoomApiError && error.status === 404) {
        return;
      }
      throw error;
    }
  },
};
