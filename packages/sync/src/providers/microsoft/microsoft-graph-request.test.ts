import { microsoftStatus } from "@sync/providers/microsoft/microsoft-error";
import { microsoftGraphRequest } from "@sync/providers/microsoft/microsoft-graph-request";
import { afterEach, describe, expect, it, mock } from "bun:test";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  mock.restore();
});

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("microsoftGraphRequest", () => {
  it("sends a bearer token and returns JSON on success", async () => {
    const fetchMock = mock(() =>
      Promise.resolve(jsonResponse(200, { id: "cal-1" })),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const data = await microsoftGraphRequest<{ id: string }>({
      accessToken: "token-1",
      url: "https://graph.microsoft.com/v1.0/me/calendars",
      fallbackError: "microsoft_calendar_list_failed",
    });

    expect(data).toEqual({ id: "cal-1" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(init.method).toBe("GET");
    expect(init.headers).toEqual({
      Authorization: "Bearer token-1",
    });
  });

  it("throws the Graph status shape classifiers already read", async () => {
    globalThis.fetch = mock(() =>
      Promise.resolve(jsonResponse(401, { error: { message: "Expired" } })),
    ) as unknown as typeof fetch;

    try {
      await microsoftGraphRequest({
        accessToken: "token-1",
        url: "https://graph.microsoft.com/v1.0/me/events",
        fallbackError: "microsoft_event_delta_failed",
      });
      expect.unreachable("expected the request to reject");
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).toBe("Expired");
      expect(microsoftStatus(error)).toBe(401);
    }
  });

  it("retries a 429 after Retry-After and then succeeds", async () => {
    const fetchMock = mock(() => {
      if (fetchMock.mock.calls.length === 1) {
        return Promise.resolve(
          new Response(JSON.stringify({ error: { message: "throttled" } }), {
            status: 429,
            headers: { "Retry-After": "0", "Content-Type": "application/json" },
          }),
        );
      }
      return Promise.resolve(jsonResponse(200, { id: "cal-2" }));
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const data = await microsoftGraphRequest<{ id: string }>({
      accessToken: "token-1",
      url: "https://graph.microsoft.com/v1.0/me/calendars",
      fallbackError: "microsoft_calendar_list_failed",
    });

    expect(data).toEqual({ id: "cal-2" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("attaches HTTP status and content-type when the JSON body is not parseable", async () => {
    const fetchMock = mock(() =>
      Promise.resolve(
        new Response("<html>bad gateway</html>", {
          status: 502,
          headers: { "Content-Type": "text/html" },
        }),
      ),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    try {
      await microsoftGraphRequest({
        accessToken: "token-1",
        url: "https://graph.microsoft.com/v1.0/me/calendars",
        fallbackError: "microsoft_calendar_list_failed",
        retrySleep: async () => {},
      });
      expect.unreachable("expected the request to reject");
    } catch (error) {
      expect((error as Error).message).toBe("Failed to parse JSON");
      expect(microsoftStatus(error)).toBe(502);
      expect(
        (error as { response?: { headers?: { "content-type"?: string } } })
          .response?.headers?.["content-type"],
      ).toBe("text/html");
    }
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it.each([
    {
      label: "graph.microsoft.com",
      url: "https://graph.microsoft.com/v1.0/me/calendars",
      expectFetch: true,
    },
    {
      label: "@odata.nextLink on graph",
      url: "https://graph.microsoft.com/v1.0/me/events?$skiptoken=page-2",
      expectFetch: true,
    },
    {
      label: "@odata.deltaLink on graph",
      url: "https://graph.microsoft.com/v1.0/me/events/delta?$deltatoken=sync-1",
      expectFetch: true,
    },
    {
      label: "relative path resolved on graph",
      url: "/v1.0/me/calendars",
      expectFetch: true,
    },
    {
      label: "other host",
      url: "https://evil.com/v1.0/me/calendars",
      expectFetch: false,
    },
    {
      label: "http scheme",
      url: "http://graph.microsoft.com/v1.0/me/calendars",
      expectFetch: false,
    },
    {
      label: "subdomain lookalike",
      url: "https://graph.microsoft.com.evil.com/v1.0/me/calendars",
      expectFetch: false,
    },
    {
      label: "path lookalike",
      url: "https://evil.com/graph.microsoft.com/v1.0/me/calendars",
      expectFetch: false,
    },
    {
      label: "userinfo before graph host",
      url: "https://attacker@graph.microsoft.com/v1.0/me/calendars",
      expectFetch: false,
    },
    {
      label: "userinfo redirect host",
      url: "https://graph.microsoft.com@evil.com/v1.0/me/calendars",
      expectFetch: false,
    },
    {
      label: "scheme-relative host switch",
      url: "//evil.com/v1.0/me/calendars",
      expectFetch: false,
    },
    {
      label: "non-default port",
      url: "https://graph.microsoft.com:8443/v1.0/me/calendars",
      expectFetch: false,
    },
  ])(
    "URL guard ($label): $expectFetch ? allows request : rejects without fetch",
    async ({ url, expectFetch }) => {
      const fetchMock = mock(() =>
        Promise.resolve(jsonResponse(200, { ok: true })),
      );
      globalThis.fetch = fetchMock as unknown as typeof fetch;

      if (expectFetch) {
        await expect(
          microsoftGraphRequest({
            accessToken: "token-1",
            url,
            fallbackError: "microsoft_calendar_list_failed",
          }),
        ).resolves.toEqual({ ok: true });
        expect(fetchMock).toHaveBeenCalledTimes(1);
        const [, init] = fetchMock.mock.calls[0] as unknown as [
          Request | URL,
          RequestInit,
        ];
        const requestUrl =
          fetchMock.mock.calls[0]?.[0] instanceof URL
            ? (fetchMock.mock.calls[0][0] as URL).href
            : String(fetchMock.mock.calls[0]?.[0]);
        expect(requestUrl).toMatch(/^https:\/\/graph\.microsoft\.com\//);
        expect(init.headers).toEqual({ Authorization: "Bearer token-1" });
        return;
      }

      await expect(
        microsoftGraphRequest({
          accessToken: "secret-token",
          url,
          fallbackError: "microsoft_calendar_list_failed",
        }),
      ).rejects.toThrow(
        "Microsoft Graph requests must target https://graph.microsoft.com",
      );
      expect(fetchMock).toHaveBeenCalledTimes(0);
    },
  );

  it("skips the JSON body on a successful emptyOk delete", async () => {
    const fetchMock = mock(() =>
      Promise.resolve(new Response(null, { status: 204 })),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await expect(
      microsoftGraphRequest<void>({
        accessToken: "token-1",
        url: "https://graph.microsoft.com/v1.0/subscriptions/sub-1",
        method: "DELETE",
        fallbackError: "microsoft_subscription_delete_failed",
        emptyOk: true,
      }),
    ).resolves.toBeUndefined();
  });
});
