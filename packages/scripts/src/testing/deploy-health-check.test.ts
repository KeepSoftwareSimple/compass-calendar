import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";

const HEALTH_CHECK_SCRIPT = ".github/scripts/deploy-health-check.sh";

async function runHealthScriptFunction(
  command: string,
  env: Record<string, string> = {},
) {
  const proc = Bun.spawn(
    ["bash", "-c", `. ${HEALTH_CHECK_SCRIPT}; ${command}`],
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        SSH_TARGET: "",
        ...env,
      },
      stderr: "pipe",
      stdout: "pipe",
    },
  );

  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);

  return { exitCode, stderr, stdout };
}

describe("deploy health check script contract", () => {
  it("joins BACKEND_API_URL onto /config, not /api/config", () => {
    const script = readFileSync(HEALTH_CHECK_SCRIPT, "utf8");

    expect(script).toContain('url="${BACKEND_API_URL%/}/health"');
    expect(script).toContain('url="${BACKEND_API_URL%/}/config"');
    expect(script).not.toContain('url="${BACKEND_API_URL%/}/api/config"');
  });

  it("ignores mongo InterruptedAtShutdown (11600) rollout noise in compose logs", async () => {
    const result = await runHealthScriptFunction(`
logs=$(cat <<'EOF'
mongo-1  | {"code":11600,"codeName":"InterruptedAtShutdown"}
sync-1   | sync worker ready
EOF
)
if compose_logs_have_fatal_errors "$logs"; then exit 1; else exit 0; fi
`);

    expect(result.exitCode).toBe(0);
    expect(result.stderr).toBe("");
  });

  it("still flags ECONNREFUSED in compose logs after benign filtering", async () => {
    const sample = `backend-a-1 | Error: connect ECONNREFUSED 127.0.0.1:27017`;

    const result = await runHealthScriptFunction(
      `logs='${sample}'; compose_log_fatal_lines "$logs"`,
    );

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain("ECONNREFUSED");
  });

  it("scopes compose log fetch to the latest running container start", () => {
    const script = readFileSync(HEALTH_CHECK_SCRIPT, "utf8");

    expect(script).toContain("docker inspect --format '{{.State.StartedAt}}'");
    expect(script).not.toContain("logs --tail=200 --since=15m --no-color");
    expect(script).toContain("logs --tail=200 --since=\\$since --no-color");
    expect(script).toContain("compose_log_benign_pattern");
  });

  it("reports an availability skip rather than success when no fixture exists", async () => {
    const result = await runHealthScriptFunction(
      "run_configured_meet_availability_check; exit $?",
      {
        UPTIME_MEET_AVAILABILITY_SLUG: "",
        UPTIME_PUBLIC_MEET_SLUG: "",
        UPTIME_MEET_SLUG: "",
      },
    );
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain("skipped public-meet-availability");
    expect(result.stdout).not.toContain("ok public-meet-availability");
  });

  it("prefers the read-only fixture without changing the lifecycle fixture", async () => {
    const result = await runHealthScriptFunction(
      'check_public_meet_availability() { printf "%s\n" "$1"; }; run_check() { shift; "$@"; }; run_configured_meet_availability_check',
      {
        UPTIME_MEET_AVAILABILITY_SLUG: "read-only-fixture",
        UPTIME_PUBLIC_MEET_SLUG: "public-profile",
        UPTIME_MEET_SLUG: "test-fixture",
      },
    );
    expect(result.stdout.trim()).toBe("read-only-fixture");
  });

  it("prefers the dedicated fixture over the configured public monitor slug", async () => {
    const result = await runHealthScriptFunction(
      'check_public_meet_availability() { printf "%s\n" "$1"; }; run_check() { shift; "$@"; }; run_configured_meet_availability_check',
      {
        UPTIME_MEET_AVAILABILITY_SLUG: "",
        UPTIME_PUBLIC_MEET_SLUG: "public-profile",
        UPTIME_MEET_SLUG: "test-fixture",
      },
    );
    expect(result.stdout.trim()).toBe("test-fixture");
  });

  it("uses the explicitly configured public slug when no dedicated fixture is set", async () => {
    const result = await runHealthScriptFunction(
      'check_public_meet_availability() { printf "%s\n" "$1"; }; run_check() { shift; "$@"; }; run_configured_meet_availability_check',
      {
        UPTIME_MEET_AVAILABILITY_SLUG: "",
        UPTIME_PUBLIC_MEET_SLUG: "public-profile",
        UPTIME_MEET_SLUG: "",
      },
    );
    expect(result.stdout.trim()).toBe("public-profile");
  });

  it.each([
    [{ slots: [], bookable: true }, 0, ""],
    [
      {
        slots: [
          {
            slotStart: "2026-12-26T09:00:00.000Z",
            slotEnd: "2026-12-26T09:30:00.000Z",
          },
        ],
        bookable: true,
      },
      0,
      "",
    ],
    [{ slots: [], bookable: false }, 1, "BOOKING_PROBE_COVERAGE_GAP"],
    [{ slots: [], bookable: "true" }, 1, "BOOKING_PROBE_FAILED"],
    [{ bookable: true }, 1, "BOOKING_PROBE_FAILED"],
    [
      { slots: [{ slotStart: "not an available slot" }], bookable: true },
      1,
      "BOOKING_PROBE_FAILED",
    ],
    [{ bookable: false }, 1, "BOOKING_PROBE_FAILED"],
  ])(
    "checks public availability without requiring open slots",
    async (body, expected, diagnostic) => {
      const requested: URL[] = [];
      const server = Bun.serve({
        hostname: "127.0.0.1",
        port: 0,
        fetch(req) {
          requested.push(new URL(req.url));
          return Response.json(body);
        },
      });

      try {
        const result = await runHealthScriptFunction(
          "check_public_meet_availability uptime-fixture; exit $?",
          { FRONTEND_URL: `http://127.0.0.1:${server.port}` },
        );
        expect(result.exitCode).toBe(expected);
        expect(result.stdout).toContain(diagnostic);
        if (!diagnostic) expect(result.stdout).toBe("");
        if (diagnostic === "BOOKING_PROBE_COVERAGE_GAP") {
          expect(result.stdout).not.toContain("BOOKING_PROBE_FAILED");
        }
        expect(result.stdout).not.toContain("uptime-fixture");
        expect(requested).toHaveLength(1);
        const [url] = requested;
        expect(url!.pathname).toBe("/api/booking/pages/uptime-fixture/slots");
        expect(url!.searchParams.get("timeZone")).toBe("UTC");
        const start = Date.parse(url!.searchParams.get("start")!);
        const end = Date.parse(url!.searchParams.get("end")!);
        expect(end - start).toBeGreaterThanOrEqual(86399000);
        expect(end - start).toBeLessThanOrEqual(86401000);
      } finally {
        server.stop(true);
      }
    },
  );

  it("probes /api/config when BACKEND_API_URL already ends in /api", async () => {
    const requested: string[] = [];
    const server = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      fetch(req) {
        const path = new URL(req.url).pathname;
        requested.push(path);
        if (path === "/api/config") {
          return Response.json({ version: "0.5.27" });
        }
        return new Response("not found", { status: 404 });
      },
    });

    try {
      const result = await runHealthScriptFunction(
        "validate_backend_config_version; exit $?",
        {
          BACKEND_API_URL: `http://127.0.0.1:${server.port}/api`,
          RELEASE_TAG: "v0.5.27",
        },
      );

      expect(result.stderr).toBe("");
      expect(result.exitCode).toBe(0);
      expect(result.stdout).toContain("ok backend-config-version");
      expect(requested).toEqual(["/api/config"]);
    } finally {
      server.stop(true);
    }
  });
});
