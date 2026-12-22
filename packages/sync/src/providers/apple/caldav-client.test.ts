import {
  buildPropfindBody,
  CaldavClientError,
  type CaldavFetch,
  createCaldavClient,
  discoverCalendars,
  stripAppleColorAlpha,
} from "@sync/providers/apple/caldav-client";

const PRINCIPAL_XML = `<?xml version="1.0" encoding="utf-8"?>
<D:multistatus xmlns:D="DAV:">
  <D:response>
    <D:href>/</D:href>
    <D:propstat>
      <D:prop>
        <D:current-user-principal>
          <D:href>/123456789/principal/</D:href>
        </D:current-user-principal>
      </D:prop>
      <D:status>HTTP/1.1 200 OK</D:status>
    </D:propstat>
  </D:response>
</D:multistatus>`;

const HOME_SET_XML = `<?xml version="1.0" encoding="utf-8"?>
<D:multistatus xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav">
  <D:response>
    <D:href>/123456789/principal/</D:href>
    <D:propstat>
      <D:prop>
        <C:calendar-home-set>
          <D:href>/123456789/calendars/</D:href>
        </C:calendar-home-set>
      </D:prop>
      <D:status>HTTP/1.1 200 OK</D:status>
    </D:propstat>
  </D:response>
</D:multistatus>`;

const CALENDARS_XML = `<?xml version="1.0" encoding="utf-8"?>
<D:multistatus xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav" xmlns:ICAL="http://apple.com/ns/ical/" xmlns:CS="http://calendarserver.org/ns/">
  <D:response>
    <D:href>/123456789/calendars/</D:href>
    <D:propstat>
      <D:prop/>
      <D:status>HTTP/1.1 200 OK</D:status>
    </D:propstat>
  </D:response>
  <D:response>
    <D:href>/123456789/calendars/home/</D:href>
    <D:propstat>
      <D:prop>
        <D:displayname>home</D:displayname>
        <D:resourcetype><D:collection/><C:calendar/></D:resourcetype>
        <ICAL:calendar-color>#FFCC00FF</ICAL:calendar-color>
        <D:current-user-privilege-set>
          <D:privilege><D:write/></D:privilege>
          <D:privilege><D:read/></D:privilege>
        </D:current-user-privilege-set>
        <C:supported-calendar-component-set>
          <C:comp name="VEVENT"/>
        </C:supported-calendar-component-set>
        <CS:getctag>ctag-home</CS:getctag>
        <D:sync-token>sync-home</D:sync-token>
      </D:prop>
      <D:status>HTTP/1.1 200 OK</D:status>
    </D:propstat>
  </D:response>
  <D:response>
    <D:href>/123456789/calendars/work/</D:href>
    <D:propstat>
      <D:prop>
        <D:displayname>Work</D:displayname>
        <D:resourcetype><D:collection/><C:calendar/></D:resourcetype>
        <ICAL:calendar-color>#336699FF</ICAL:calendar-color>
        <D:current-user-privilege-set>
          <D:privilege><D:read/></D:privilege>
        </D:current-user-privilege-set>
        <C:supported-calendar-component-set>
          <C:comp name="VEVENT"/>
        </C:supported-calendar-component-set>
      </D:prop>
      <D:status>HTTP/1.1 200 OK</D:status>
    </D:propstat>
  </D:response>
  <D:response>
    <D:href>/123456789/calendars/inbox/</D:href>
    <D:propstat>
      <D:prop>
        <D:displayname>Inbox</D:displayname>
        <D:resourcetype><D:collection/><C:schedule-inbox/></D:resourcetype>
      </D:prop>
      <D:status>HTTP/1.1 200 OK</D:status>
    </D:propstat>
  </D:response>
</D:multistatus>`;

function scriptedFetch(
  handlers: Array<
    (url: string, init?: RequestInit) => Response | Promise<Response>
  >,
): CaldavFetch {
  let call = 0;
  return async (url, init) => {
    const handler = handlers[call];
    if (!handler) {
      throw new Error(`No handler scripted for request ${call} to ${url}`);
    }
    call += 1;
    return handler(String(url), init);
  };
}

function xmlResponse(body: string, status = 207): Response {
  return new Response(body, {
    status,
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
}

describe("buildPropfindBody", () => {
  it("requests each property in its XML namespace", () => {
    const body = buildPropfindBody([
      "current-user-principal",
      "calendar-home-set",
      "displayname",
      "calendar-color",
      "supported-calendar-component-set",
      "getctag",
      "sync-token",
    ]);

    expect(body).toContain("<d:current-user-principal/>");
    expect(body).toContain("<cal:calendar-home-set/>");
    expect(body).toContain("<d:displayname/>");
    expect(body).toContain("<ical:calendar-color/>");
    expect(body).toContain("<cal:supported-calendar-component-set/>");
    expect(body).toContain("<cs:getctag/>");
    expect(body).toContain("<d:sync-token/>");
    expect(body).not.toContain("<d:calendar-home-set/>");
    expect(body).not.toContain("<d:supported-calendar-component-set/>");
    expect(body).not.toContain("<d:getctag/>");
    expect(body).not.toContain("<d:calendar-color/>");
  });
});

describe("caldav-client", () => {
  it("requests calendar-home-set in the CalDAV namespace during discovery", async () => {
    const bodies: string[] = [];
    const fetchImpl = scriptedFetch([
      (_url, init) => {
        bodies.push(String(init?.body ?? ""));
        return xmlResponse(PRINCIPAL_XML);
      },
      (_url, init) => {
        bodies.push(String(init?.body ?? ""));
        return xmlResponse(HOME_SET_XML);
      },
      (_url, init) => {
        bodies.push(String(init?.body ?? ""));
        return xmlResponse(CALENDARS_XML);
      },
    ]);
    const client = createCaldavClient(
      { username: "user@icloud.com", password: "app-specific" },
      fetchImpl,
    );

    await discoverCalendars(client, {
      username: "user@icloud.com",
      password: "app-specific",
    });

    expect(bodies[1]).toContain("<cal:calendar-home-set/>");
    expect(bodies[1]).not.toContain("<d:calendar-home-set/>");
    expect(bodies[2]).toContain("<ical:calendar-color/>");
    expect(bodies[2]).toContain("<cal:supported-calendar-component-set/>");
    expect(bodies[2]).toContain("<cs:getctag/>");
  });

  it("discovers principal, home, and writable calendars", async () => {
    const fetchImpl = scriptedFetch([
      (_url, init) => {
        expect(init?.body).toContain("<d:current-user-principal/>");
        return xmlResponse(PRINCIPAL_XML);
      },
      (_url, init) => {
        expect(init?.body).toContain(
          '<d:propfind xmlns:d="DAV:" xmlns:cal="urn:ietf:params:xml:ns:caldav"',
        );
        expect(init?.body).toContain("<cal:calendar-home-set/>");
        return xmlResponse(HOME_SET_XML);
      },
      (_url, init) => {
        expect(init?.body).toContain("<cal:supported-calendar-component-set/>");
        expect(init?.body).toContain("<ical:calendar-color/>");
        expect(init?.body).toContain("<cs:getctag/>");
        expect(init?.body).toContain("<d:sync-token/>");
        return xmlResponse(CALENDARS_XML);
      },
    ]);
    const client = createCaldavClient(
      { username: "user@icloud.com", password: "app-specific" },
      fetchImpl,
    );

    const calendars = await discoverCalendars(client, {
      username: "user@icloud.com",
      password: "app-specific",
    });

    expect(calendars).toHaveLength(2);
    expect(calendars.map((calendar) => calendar.displayName)).toEqual([
      "home",
      "Work",
    ]);
    expect(calendars[0]?.writable).toBe(true);
    expect(calendars[0]?.color).toBe("#FFCC00");
    expect(calendars[1]?.writable).toBe(false);
  });

  it("follows a partition redirect before replaying the request", async () => {
    const fetchImpl = scriptedFetch([
      () =>
        new Response("", {
          status: 301,
          headers: {
            Location: "https://p42-caldav.icloud.com/",
          },
        }),
      () => xmlResponse(PRINCIPAL_XML),
      () => xmlResponse(HOME_SET_XML),
      () => xmlResponse(CALENDARS_XML),
    ]);
    const client = createCaldavClient(
      { username: "user@icloud.com", password: "secret" },
      fetchImpl,
    );

    await discoverCalendars(client, {
      username: "user@icloud.com",
      password: "secret",
    });
  });

  it("discovers home when the server only answers CalDAV-namespace calendar-home-set", async () => {
    const emptyHomeXml = `<?xml version="1.0" encoding="utf-8"?>
<D:multistatus xmlns:D="DAV:">
  <D:response>
    <D:href>/123456789/principal/</D:href>
    <D:propstat>
      <D:prop/>
      <D:status>HTTP/1.1 200 OK</D:status>
    </D:propstat>
  </D:response>
</D:multistatus>`;
    const fetchImpl = scriptedFetch([
      () => xmlResponse(PRINCIPAL_XML),
      (_url, init) => {
        const body = String(init?.body ?? "");
        return xmlResponse(
          body.includes("<cal:calendar-home-set/>")
            ? HOME_SET_XML
            : emptyHomeXml,
        );
      },
      () => xmlResponse(CALENDARS_XML),
    ]);
    const client = createCaldavClient(
      { username: "user@icloud.com", password: "secret" },
      fetchImpl,
    );

    const calendars = await discoverCalendars(client, {
      username: "user@icloud.com",
      password: "secret",
    });

    expect(calendars.length).toBeGreaterThan(0);
  });

  it("maps 401 to authExpired", async () => {
    const fetchImpl = scriptedFetch([() => new Response("", { status: 401 })]);
    const client = createCaldavClient(
      { username: "user@icloud.com", password: "wrong" },
      fetchImpl,
    );

    await expect(
      discoverCalendars(client, {
        username: "user@icloud.com",
        password: "wrong",
      }),
    ).rejects.toMatchObject({ reason: "authExpired" });
  });

  it("maps 503 to transient", async () => {
    const fetchImpl = scriptedFetch([() => new Response("", { status: 503 })]);
    const client = createCaldavClient(
      { username: "user@icloud.com", password: "secret" },
      fetchImpl,
    );

    await expect(
      discoverCalendars(client, {
        username: "user@icloud.com",
        password: "secret",
      }),
    ).rejects.toMatchObject({ reason: "transient" });
  });

  it("redacts Authorization from thrown errors", async () => {
    const fetchImpl = async () => {
      throw new Error("network failed with Authorization: Basic c2VjcmV0");
    };
    const client = createCaldavClient(
      { username: "user@icloud.com", password: "secret" },
      fetchImpl,
    );

    try {
      await client.propfind("https://caldav.icloud.com/", ["displayname"], 0);
      throw new Error("expected propfind to fail");
    } catch (error) {
      expect(error).toBeInstanceOf(CaldavClientError);
      expect(String(error)).not.toContain("Basic c2VjcmV0");
    }
  });

  it("skips VTODO-only collections such as Reminders", async () => {
    const remindersOnlyXml = `<?xml version="1.0" encoding="utf-8"?>
<D:multistatus xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav">
  <D:response>
    <D:href>/123456789/calendars/reminders/</D:href>
    <D:propstat>
      <D:prop>
        <D:displayname>Reminders</D:displayname>
        <D:resourcetype><D:collection/><C:calendar/></D:resourcetype>
        <C:supported-calendar-component-set>
          <C:comp name="VTODO"/>
        </C:supported-calendar-component-set>
      </D:prop>
      <D:status>HTTP/1.1 200 OK</D:status>
    </D:propstat>
  </D:response>
</D:multistatus>`;
    const fetchImpl = scriptedFetch([
      () => xmlResponse(PRINCIPAL_XML),
      () => xmlResponse(HOME_SET_XML),
      () => xmlResponse(remindersOnlyXml),
    ]);
    const client = createCaldavClient(
      { username: "user@icloud.com", password: "secret" },
      fetchImpl,
    );

    const calendars = await discoverCalendars(client, {
      username: "user@icloud.com",
      password: "secret",
    });

    expect(calendars).toEqual([]);
  });

  it("supports put, delete, get, and report helpers", async () => {
    const fetchImpl = scriptedFetch([
      () =>
        new Response("", {
          status: 200,
          headers: { etag: '"etag-1"' },
        }),
      () => new Response("", { status: 204 }),
      () => new Response("BEGIN:VCALENDAR", { status: 200 }),
      () => xmlResponse("<multistatus/>"),
    ]);
    const client = createCaldavClient(
      { username: "user@icloud.com", password: "secret" },
      fetchImpl,
    );

    const put = await client.put("https://caldav.icloud.com/event.ics", "ICS", {
      ifMatch: '"etag-1"',
    });
    expect(put.status).toBe(200);
    expect(put.headers["etag"]).toBe('"etag-1"');

    const del = await client.delete(
      "https://caldav.icloud.com/event.ics",
      '"etag-1"',
    );
    expect(del.status).toBe(204);

    const get = await client.get("https://caldav.icloud.com/event.ics");
    expect(get.body).toBe("BEGIN:VCALENDAR");

    const report = await client.report(
      "https://caldav.icloud.com/",
      "<report/>",
      1,
    );
    expect(report.status).toBe(207);
  });
});

describe("stripAppleColorAlpha", () => {
  it("strips the alpha channel from Apple calendar colors", () => {
    expect(stripAppleColorAlpha("#FFCC00FF")).toBe("#FFCC00");
    expect(stripAppleColorAlpha("#336699")).toBe("#336699");
    expect(stripAppleColorAlpha(null)).toBeNull();
  });
});

describe("caldav-client credential hosts", () => {
  const credential = { username: "user@icloud.com", password: "app-specific" };

  /** Records each request's URL and Authorization header. */
  function recordingFetch(handlers: Array<(url: string) => Response>): {
    fetchImpl: CaldavFetch;
    requests: { url: string; auth: string }[];
  } {
    const requests: { url: string; auth: string }[] = [];
    let call = 0;
    const fetchImpl: CaldavFetch = async (url, init) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      requests.push({ url: String(url), auth: headers["Authorization"] ?? "" });
      const handler = handlers[call];
      call += 1;
      if (!handler) throw new Error(`Unscripted request to ${String(url)}`);
      return handler(String(url));
    };
    return { fetchImpl, requests };
  }

  function redirectTo(location: string): () => Response {
    return () =>
      new Response("", { status: 302, headers: { Location: location } });
  }

  it.each([
    "https://attacker.example/collect",
    "https://icloud.com.attacker.example/",
    "https://noticloud.com/",
    "https://p42-caldav.icloud.com:8443/",
  ])("does not follow a redirect to %s", async (location) => {
    const { fetchImpl, requests } = recordingFetch([redirectTo(location)]);
    const client = createCaldavClient(credential, fetchImpl);

    await expect(
      client.propfind("https://caldav.icloud.com/", ["displayname"], 0),
    ).rejects.toBeInstanceOf(CaldavClientError);
    expect(requests.map((request) => request.url)).toEqual([
      "https://caldav.icloud.com/",
    ]);
  });

  it("does not follow a redirect that downgrades to http", async () => {
    const { fetchImpl, requests } = recordingFetch([
      redirectTo("http://p42-caldav.icloud.com/"),
    ]);
    const client = createCaldavClient(credential, fetchImpl);

    await expect(
      client.put("https://caldav.icloud.com/event.ics", "ICS"),
    ).rejects.toBeInstanceOf(CaldavClientError);
    expect(requests).toHaveLength(1);
  });

  it("does not request a discovery href outside iCloud", async () => {
    const outsidePrincipal = PRINCIPAL_XML.replace(
      "/123456789/principal/",
      "https://attacker.example/principal/",
    );
    const { fetchImpl, requests } = recordingFetch([
      () => xmlResponse(outsidePrincipal),
    ]);
    const client = createCaldavClient(credential, fetchImpl);

    await expect(discoverCalendars(client, credential)).rejects.toBeInstanceOf(
      CaldavClientError,
    );
    expect(requests.map((request) => request.url)).toEqual([
      "https://caldav.icloud.com/",
    ]);
  });

  it("refuses an http URL before sending anything", async () => {
    const { fetchImpl, requests } = recordingFetch([]);
    const client = createCaldavClient(credential, fetchImpl);

    await expect(
      client.get("http://caldav.icloud.com/event.ics"),
    ).rejects.toBeInstanceOf(CaldavClientError);
    expect(requests).toHaveLength(0);
  });

  it("keeps the credential on the iCloud partition redirect", async () => {
    const { fetchImpl, requests } = recordingFetch([
      () =>
        new Response("", {
          status: 301,
          headers: { Location: "https://p42-caldav.icloud.com/" },
        }),
      () => xmlResponse(PRINCIPAL_XML),
      () => xmlResponse(HOME_SET_XML),
      () => xmlResponse(CALENDARS_XML),
    ]);
    const client = createCaldavClient(credential, fetchImpl);

    const calendars = await discoverCalendars(client, credential);

    expect(calendars).toHaveLength(2);
    expect(requests[1]?.url).toBe("https://p42-caldav.icloud.com/");
    expect(requests[1]?.auth).toStartWith("Basic ");
    expect(
      requests.every((request) => request.auth === requests[0]?.auth),
    ).toBe(true);
  });
});
