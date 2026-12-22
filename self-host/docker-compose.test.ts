import { afterEach, describe, expect, it } from "bun:test";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, normalize } from "node:path";

const repoRoot = join(import.meta.dir, "..");

function readRepoFile(path: string): string {
  return readFileSync(join(repoRoot, path), { encoding: "utf8" });
}

/** Relative TS imports reachable from serve-web.ts at Docker runtime. */
function serveWebRuntimeModulePaths(): string[] {
  const queue = ["self-host/serve-web.ts"];
  const seen = new Set<string>();

  while (queue.length > 0) {
    const file = queue.pop()!;
    if (seen.has(file)) {
      continue;
    }
    seen.add(file);

    const content = readRepoFile(file);
    for (const match of content.matchAll(/from "(\.[^"]+)"/g)) {
      const resolved = normalize(join(dirname(file), match[1]!));
      const withExt = resolved.endsWith(".ts") ? resolved : `${resolved}.ts`;
      if (!seen.has(withExt)) {
        queue.push(withExt);
      }
    }
  }

  return [...seen].sort();
}

async function runHealthScript(
  args: string[],
  env: Record<string, string> = {},
) {
  const reportDir = makeTempDir();
  const proc = Bun.spawn(
    ["bash", join(repoRoot, ".github/scripts/deploy-health-check.sh"), ...args],
    {
      cwd: repoRoot,
      env: {
        ...process.env,
        HEALTH_CHECK_REPORT_FILE: join(reportDir, "report.txt"),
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

async function runHealthScriptFunction(
  command: string,
  env: Record<string, string> = {},
) {
  const proc = Bun.spawn(
    ["bash", "-c", `. .github/scripts/deploy-health-check.sh; ${command}`],
    {
      cwd: repoRoot,
      env: {
        ...process.env,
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

function makeTempDir() {
  const dir = mkdtempSync(join(tmpdir(), "compass-health-check-"));
  tempDirs.push(dir);
  return dir;
}

const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { force: true, recursive: true });
  }
});

describe("self-host docker compose", () => {
  it("builds the backend image without build-time Compass config", () => {
    const dockerfile = readRepoFile("self-host/Dockerfile.backend");

    expect(dockerfile).toContain("RUN bun run build:backend");
    expect(dockerfile).not.toContain("--environment");
  });

  it("keeps PostHog out of the self-host web image", () => {
    const dockerfile = readRepoFile("self-host/Dockerfile.web");

    expect(dockerfile).not.toContain("COMPASS_WEB_BUILD_CONFIG_B64");
    expect(dockerfile).not.toContain("POSTHOG_");
    expect(dockerfile).not.toContain("posthog:");
  });

  it("mounts compass.yaml into backend app containers", () => {
    const compose = readFileSync(join(import.meta.dir, "compose.yaml"), {
      encoding: "utf8",
    });

    expect(compose).toContain("COMPASS_CONFIG_FILE: /app/compass.yaml");
    expect(compose).toContain(
      "COMPASS_CONFIG_REVISION: ${COMPASS_CONFIG_REVISION:-}",
    );
    expect(compose).toContain(
      "- $".concat(
        "{COMPASS_CONFIG_FILE:-./compass.yaml}:/app/compass.yaml:ro",
      ),
    );
    expect(compose).toContain("backend-a:");
    expect(compose).toContain("backend-b:");
  });

  it("exports COMPASS_CONFIG_REVISION from compass.yaml for compose", () => {
    const compass = readRepoFile("self-host/compass");
    const config = readRepoFile("self-host/config.sh");

    expect(config).toContain("config_file_revision()");
    expect(compass).toContain(
      'export COMPASS_CONFIG_REVISION="$(config_file_revision)"',
    );
  });

  it("builds the sync image without build-time Compass config", () => {
    const dockerfile = readRepoFile("self-host/Dockerfile.sync");

    expect(dockerfile).toContain("RUN bun run build:sync");
    expect(dockerfile).not.toContain("--environment");
  });

  it("ships guest-meet routing helpers in the booking-web runtime image", () => {
    const dockerfile = readRepoFile("apps/booking-web/Dockerfile");

    expect(dockerfile).toContain("guest-meet-static-path.ts");
    expect(dockerfile).toContain("compressible-static-types.ts");
    expect(dockerfile).toContain("self-host/serve-web.ts");
  });

  it("ships every file serve-web.ts imports in each web runtime image", () => {
    const runtimeModules = serveWebRuntimeModulePaths();
    expect(runtimeModules).toContain("apps/calendar-web/spa-route-path.ts");
    expect(runtimeModules).toContain(
      "apps/calendar-web/src/common/constants/routes.ts",
    );

    for (const file of [
      "self-host/Dockerfile.web",
      ".github/docker/Dockerfile.web",
      "apps/booking-web/Dockerfile",
    ]) {
      const dockerfile = readRepoFile(file);
      for (const imported of runtimeModules) {
        if (!imported.startsWith("apps/calendar-web/")) {
          continue;
        }
        expect(dockerfile).toContain(`/app/${imported} ./${imported}`);
      }
    }
  });

  it("installs bun deps before copying the full source tree", () => {
    for (const file of [
      "self-host/Dockerfile.backend",
      "self-host/Dockerfile.sync",
      "self-host/Dockerfile.web",
      "apps/booking-web/Dockerfile",
      ".github/docker/Dockerfile.web",
    ]) {
      const dockerfile = readRepoFile(file);
      const installAt = dockerfile.search(
        /^RUN bun install --frozen-lockfile$/m,
      );
      const copySourceAt = dockerfile.search(/^COPY \. \.$/m);
      expect(installAt).toBeGreaterThan(-1);
      expect(copySourceAt).toBeGreaterThan(installAt);
    }
  });

  it("copies every workspace package.json before frozen bun install", () => {
    const workspacePackageJson = [
      "packages/backend/package.json",
      "packages/core/package.json",
      "packages/scripts/package.json",
      "packages/sync/package.json",
      "apps/calendar-web/package.json",
      "apps/booking-web/package.json",
    ];
    for (const file of [
      "self-host/Dockerfile.backend",
      "self-host/Dockerfile.sync",
      "self-host/Dockerfile.web",
      ".github/docker/Dockerfile.web",
    ]) {
      const dockerfile = readRepoFile(file);
      for (const pkgJson of workspacePackageJson) {
        expect(dockerfile).toContain(`COPY ${pkgJson} ${pkgJson}`);
      }
    }
  });

  it("caches each publish-docker-images build with a per-image GHA scope", () => {
    const workflow = readRepoFile(
      ".github/workflows/publish-docker-images.yml",
    );

    for (const image of ["backend", "sync", "mongo", "web"]) {
      expect(workflow).toContain(`cache-from: type=gha,scope=compass-${image}`);
      expect(workflow).toContain(
        `cache-to: type=gha,mode=max,scope=compass-${image}`,
      );
    }
  });

  it("gates booking-web behind its own profile without changing calendar-web", () => {
    const compose = readFileSync(join(import.meta.dir, "compose.yaml"), {
      encoding: "utf8",
    });

    const webBlock = compose
      .slice(compose.indexOf("\n  web:\n") + 1)
      .split(/\n {2}\w/)[0];
    expect(webBlock).toContain("switchbacktech/compass-web:");
    expect(webBlock).toContain("*web-port");
    expect(webBlock).toContain("depends_on:");
    expect(webBlock).toContain("api-proxy:");
    expect(webBlock).toContain("condition: service_healthy");

    expect(compose).toContain("switchbacktech/compass-booking-web:");
    expect(compose).toContain(
      'booking-web: &booking-web-port "127.0.0.1:'.concat(
        "$",
        '{BOOKING_WEB_PORT:-9082}:9081"',
      ),
    );
    const bookingBlock = compose
      .slice(compose.indexOf("  booking-web:\n"))
      .split(/\n {2}\w/)[0];
    expect(bookingBlock).toContain("profiles: [booking]");
    expect(bookingBlock).toContain("apps/booking-web/Dockerfile");
    expect(bookingBlock).toContain("WEB_ROOT: /app/build/booking-web");
    expect(bookingBlock).toContain('WEB_SERVES_GUEST_MEET: "true"');
    expect(bookingBlock).toContain("tmpfs:");
    expect(bookingBlock).toContain("healthcheck:");
  });

  it("gates the passive sync service behind its own profile", () => {
    const compose = readFileSync(join(import.meta.dir, "compose.yaml"), {
      encoding: "utf8",
    });

    expect(compose).toContain("switchbacktech/compass-sync:");
    // Sync must be ready to reach storage before a deploy is healthy.
    expect(compose).toContain("http://127.0.0.1:3010/health/ready");
    // "  sync:\n" (colon-then-newline) picks the services.sync: block, not
    // the earlier "  sync: &sync-port ..." x-local-bindings anchor line.
    const syncBlock = compose
      .slice(compose.indexOf("  sync:\n"))
      .split(/\n {2}\w/)[0];
    // The `sync` profile lets a deploy start the container only where an
    // isolated sync database is provisioned.
    expect(syncBlock).toContain("profiles: [sync]");
    // Loopback-only publish so host Caddy can proxy `/sync/*` OAuth/webhooks,
    // port configurable like the web/backend bindings.
    expect(syncBlock).toContain("*sync-port");
    expect(compose).toContain(
      'sync: &sync-port "127.0.0.1:'.concat("$", '{SYNC_PORT:-3010}:3010"'),
    );
    // The read-only root fs needs a writable mount for the logger's log file,
    // or the container crashes on startup.
    expect(syncBlock).toContain("compass_sync_logs:/app/logs");
    expect(compose).toContain("compass_sync_logs:");
  });

  it("omits mongo dependencies from backend app services in the base compose file", () => {
    const compose = readFileSync(join(import.meta.dir, "compose.yaml"), {
      encoding: "utf8",
    });

    const backendBlock = compose
      .slice(compose.indexOf("\n  backend-a:\n") + 1)
      .split(/\n {2}\w/)[0];
    expect(backendBlock).not.toContain("mongo:");
    expect(compose).toContain("start_period: 90s");
    expect(compose).toContain("stop_grace_period: 60s");
    expect(compose).toContain("api-proxy:");
    expect(compose).toContain("api-proxy: &api-proxy-port");
  });

  it("waits for mongo before starting backend slots and sync via the selfhosted overlay", () => {
    const overlay = readFileSync(
      join(import.meta.dir, "compose.selfhosted.yaml"),
      { encoding: "utf8" },
    );

    expect(overlay).toContain("backend-a:");
    expect(overlay).toContain("backend-b:");
    expect(overlay).toContain("depends_on:");
    expect(overlay).toContain("mongo:");
    expect(overlay).toContain("condition: service_healthy");
    expect(overlay).not.toContain("required: false");
    expect(overlay).toContain("  sync:\n    depends_on:");
  });
});

describe("self-host installer", () => {
  it("writes runnable local URLs in the generated compass config", () => {
    const installer = readRepoFile("self-host/install.sh");

    expect(installer).toContain("url: http://localhost:$WEB_PORT_VALUE");
    expect(installer).toContain("apiUrl: http://localhost:$PORT_VALUE/api");
    expect(installer).not.toContain("url: REPLACE_WITH_YOUR_WEB_URL");
    expect(installer).not.toContain("apiUrl: REPLACE_WITH_YOUR_API_URL");
    expect(installer).not.toContain("- REPLACE_WITH_YOUR_WEB_URL");
  });

  it("stops before generating new secrets when existing Docker volumes have no config", () => {
    const installer = readRepoFile("self-host/install.sh");

    expect(installer).toContain("check_missing_config_with_existing_volumes");
    expect(installer).toContain("docker volume inspect");
    expect(installer).toContain(
      "I found existing Compass Docker data, but $CONFIG_FILE is missing.",
    );
  });

  it("downloads the selfhosted mongo overlay with the base compose file", () => {
    const installer = readRepoFile("self-host/install.sh");
    const manual = readRepoFile("self-host/install-manual.sh");

    expect(installer).toContain("self-host/compose.selfhosted.yaml");
    expect(manual).toContain("self-host/compose.selfhosted.yaml");
  });

  it("writes a sync: block wired for sync-by-default, both installers", () => {
    const installer = readRepoFile("self-host/install.sh");
    const manual = readRepoFile("self-host/install-manual.sh");

    for (const script of [installer, manual]) {
      expect(script).toContain("sync:");
      expect(script).toContain(
        "mongo:27017/compass_sync?authSource=admin&replicaSet=rs0",
      );
      expect(script).toContain("execution: active");
      expect(script).toContain("serviceUrl: http://sync:3010");
    }
  });

  it("generates a sync internal auth token as a real secret, not a placeholder", () => {
    const installer = readRepoFile("self-host/install.sh");
    const manual = readRepoFile("self-host/install-manual.sh");

    expect(installer).toContain('generate_secret "Sync internal auth token"');
    expect(installer).toContain("internalAuthToken: $sync_internal_auth_token");
    expect(installer).toContain(
      'generate_base64_key "Sync credential encryption key"',
    );
    expect(installer).toContain(
      'credentialEncryptionKey: "$credential_encryption_key"',
    );
    expect(manual).toContain("SYNC_INTERNAL_AUTH_TOKEN=$(random_hex)");
    expect(manual).toContain("internalAuthToken: $SYNC_INTERNAL_AUTH_TOKEN");
    expect(manual).toContain(
      'credentialEncryptionKey: "$CREDENTIAL_ENCRYPTION_KEY"',
    );
  });

  it("uses the shared config helper in every self-host entry point", () => {
    const helper = readRepoFile("self-host/compass");
    const installer = readRepoFile("self-host/install.sh");
    const manual = readRepoFile("self-host/install-manual.sh");

    expect(readRepoFile("self-host/config.sh")).toContain("default_profiles()");
    expect(helper).toContain("CONFIG_HELPER_FILE=$INSTALL_DIR/config.sh");
    expect(helper).toContain('. "$CONFIG_HELPER_FILE"');
    expect(installer).toContain("download_config_helper");
    expect(installer).toContain('. "$CONFIG_HELPER_FILE"');
    expect(manual).toContain("CONFIG_HELPER_FILE=$COMPASS_HOME/config.sh");
    expect(manual).toContain('. "$CONFIG_HELPER_FILE"');
    expect(manual).toContain("download_atomically");
    expect(manual.indexOf('config.sh" "$CONFIG_HELPER_FILE')).toBeLessThan(
      manual.indexOf('compass" "$HELPER_FILE'),
    );

    for (const source of [helper, installer, manual]) {
      expect(source).not.toMatch(/^read_config_value\(\)/m);
      expect(source).not.toMatch(/^strip_quotes\(\)/m);
      expect(source).not.toMatch(/^default_profiles\(\)/m);
    }

    expect(installer).toContain(
      'COMPOSE_PROFILES="' + "$" + '{COMPOSE_PROFILES-$(default_profiles)}"',
    );
    expect(manual).toContain(
      'COMPOSE_PROFILES="' + "$" + '{COMPOSE_PROFILES-$(default_profiles)}"',
    );

    const deploy = readRepoFile(".github/workflows/_deploy-environment.yml");
    expect(deploy).toContain('ORCHESTRATION_DIR/config.sh"');
    expect(deploy).toContain("api-proxy/nginx.conf");
    expect(deploy).not.toContain("rm -rf ~/compass/api-proxy");
    expect(deploy).toContain('ORCHESTRATION_DIR/rolling-backend.sh"');
    expect(deploy.indexOf('ORCHESTRATION_DIR/config.sh"')).toBeLessThan(
      deploy.indexOf('ORCHESTRATION_DIR/compass"'),
    );
  });

  it("keeps an existing config helper when the manual install download fails", async () => {
    const manual = readRepoFile("self-host/install-manual.sh");
    const functionMatch = manual.match(/^download_atomically\(\)[\s\S]*?^}/m);
    if (!functionMatch)
      throw new Error("missing manual atomic download helper");

    const dir = makeTempDir();
    const helperPath = join(dir, "config.sh");
    const fakeBin = join(dir, "bin");
    const functionPath = join(dir, "download.sh");
    writeFileSync(helperPath, "working helper\n", { encoding: "utf8" });
    mkdirSync(fakeBin);
    const fakeCurl = join(fakeBin, "curl");
    writeFileSync(fakeCurl, '#!/bin/sh\nprintf partial > "$4"\nexit 1\n');
    chmodSync(fakeCurl, 0o755);
    writeFileSync(functionPath, `${functionMatch[0]}\n`, { encoding: "utf8" });

    const proc = Bun.spawn(
      [
        "sh",
        "-c",
        '. "$1"; download_atomically test "$2"',
        "--",
        functionPath,
        helperPath,
      ],
      {
        cwd: repoRoot,
        env: { ...process.env, PATH: `${fakeBin}:${process.env.PATH}` },
        stderr: "pipe",
        stdout: "pipe",
      },
    );
    expect(await proc.exited).toBe(1);
    expect(readFileSync(helperPath, { encoding: "utf8" })).toBe(
      "working helper\n",
    );
  });
});

// Run the helper's profile derivation against a throwaway config. Sourcing just
// the pure functions keeps this a behavior test rather than a string match, so
// it fails if the derivation regresses instead of only if the source is retyped.
async function runDefaultProfiles(configYaml: string) {
  const dir = makeTempDir();
  const configPath = join(dir, "compass.yaml");
  writeFileSync(configPath, `${configYaml}\n`, { encoding: "utf8" });

  const proc = Bun.spawn(
    [
      "sh",
      "-c",
      `CONFIG_FILE="$1"; . "$2"; default_profiles`,
      "--",
      configPath,
      join(repoRoot, "self-host/config.sh"),
    ],
    { cwd: repoRoot, stderr: "pipe", stdout: "pipe" },
  );

  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);

  return { exitCode, stderr, stdout: stdout.trim() };
}

describe("self-host helper", () => {
  it("lets an explicit COMPOSE_PROFILES override the derived default", () => {
    const helper = readRepoFile("self-host/compass");

    expect(helper).toContain(
      'COMPOSE_PROFILES="' + "$" + '{COMPOSE_PROFILES-$(default_profiles)}"',
    );
  });

  it("omits the selfhosted profile when mongo is external", async () => {
    // The 2026-07-29 production outage: an Atlas-backed install must not start
    // the bundled mongo, whose selfhosted overlay gates backend startup.
    const result = await runDefaultProfiles(
      [
        "mongo:",
        '  uri: "mongodb+srv://u:p@cluster.mongodb.net/prod_calendar"',
        "sync:",
        '  mongoUri: "mongodb+srv://u:p@cluster.mongodb.net/compass_sync"',
      ].join("\n"),
    );

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toBe("sync");
  });

  it("keeps the selfhosted profile when mongo is the bundled service", async () => {
    const result = await runDefaultProfiles(
      ["mongo:", '  uri: "mongodb://user:pass@mongo:27017/compass"'].join("\n"),
    );

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toBe("selfhosted");
  });

  it("adds sync alongside selfhosted when a sync database is provisioned", async () => {
    const result = await runDefaultProfiles(
      [
        "mongo:",
        '  uri: "mongodb://mongo:27017/compass"',
        "sync:",
        '  mongoUri: "mongodb://mongo:27017/compass_sync"',
      ].join("\n"),
    );

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toBe("selfhosted,sync");
  });

  it("defaults to selfhosted before a mongo uri is configured", async () => {
    const result = await runDefaultProfiles(
      ["web:", "  port: 9080"].join("\n"),
    );

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toBe("selfhosted");
  });

  it("reads the Docker image version from runtime.version", () => {
    const helper = readRepoFile("self-host/compass");

    expect(helper).toContain("read_config_value runtime.version");
    expect(helper).not.toContain("read_config_value compose.version");
  });

  it("exports SYNC_PORT from sync.port, matching the web/backend port pattern", () => {
    const helper = readRepoFile("self-host/compass");

    expect(helper).toContain(
      'export SYNC_PORT="$(strip_quotes "$(read_config_value sync.port)")"',
    );
  });

  it("exports booking-web compose env from bookingWeb config keys", () => {
    const helper = readRepoFile("self-host/compass");

    expect(helper).toContain(
      'export COMPASS_BOOKING_WEB_IMAGE="$(strip_quotes "$(read_config_value bookingWeb.image)")"',
    );
    expect(helper).toContain(
      'export BOOKING_WEB_PORT="$(strip_quotes "$(read_config_value bookingWeb.port)")"',
    );
  });

  it("rolls the backend before updating the rest of the stack", () => {
    const helper = readRepoFile("self-host/compass");
    const rolling = readRepoFile("self-host/rolling-backend.sh");

    expect(helper).toContain("rolling_backend_update");
    expect(helper).toContain("run_compose_wait");
    expect(helper).toContain(
      "compose up -d --force-recreate --no-deps web booking-web",
    );
    expect(helper).toContain("compose up -d --remove-orphans --wait");
    expect(helper).toContain(
      'timeout "$wait_sec" "$0" __internal_compose_docker',
    );
    expect(helper).not.toMatch(/timeout "\$wait_sec" compose /);
    expect(helper).toContain("rolling-backend.sh");
    expect(rolling).toContain("migrate_from_legacy_backend");
    expect(rolling).toContain("legacy_backend_publishing_port");
    expect(rolling).toContain("legacy_backend_container_id");
    expect(rolling).toContain("up_api_proxy_with_bind_retry");
    expect(rolling).toContain("rollback_legacy_cutover");
    expect(helper).toContain("migrate_from_legacy_backend");
  });

  it("passes the compose wait timeout script check", async () => {
    const scriptPath = join(import.meta.dir, "compose-wait-timeout.test.sh");
    chmodSync(scriptPath, 0o755);
    const proc = Bun.spawn(["bash", scriptPath], {
      cwd: repoRoot,
      stderr: "pipe",
      stdout: "pipe",
    });
    const [stdout, stderr, exitCode] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ]);
    expect(exitCode).toBe(0);
    expect(stdout).toContain("ok compose-wait-timeout-script-check");
    expect(stderr).toBe("");
  });

  it("passes the cutover drain timeout script check", async () => {
    const scriptPath = join(
      import.meta.dir,
      "rolling-backend.drain-timeout.test.sh",
    );
    chmodSync(scriptPath, 0o755);
    const proc = Bun.spawn(["bash", scriptPath], {
      cwd: repoRoot,
      stderr: "pipe",
      stdout: "pipe",
    });
    const [stdout, stderr, exitCode] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ]);
    expect(exitCode).toBe(0);
    expect(stdout).toContain("ok cutover-drain-timeout-script-check");
    expect(stderr).toContain("drain timeout");
  }, 20000);

  it("passes the cutover drain probe failure script check", async () => {
    const scriptPath = join(
      import.meta.dir,
      "rolling-backend.drain-probe-failure.test.sh",
    );
    chmodSync(scriptPath, 0o755);
    const proc = Bun.spawn(["sh", scriptPath], {
      cwd: repoRoot,
      stderr: "pipe",
      stdout: "pipe",
    });
    const [stdout, exitCode] = await Promise.all([
      new Response(proc.stdout).text(),
      proc.exited,
    ]);
    expect(exitCode).toBe(0);
    expect(stdout).toContain("ok cutover-drain-probe-failure-script-check");
  }, 20000);

  it("passes the cutover drain order script check", async () => {
    const scriptPath = join(
      import.meta.dir,
      "rolling-backend.drain-order.test.sh",
    );
    chmodSync(scriptPath, 0o755);
    const proc = Bun.spawn(["bash", scriptPath], {
      cwd: repoRoot,
      stderr: "pipe",
      stdout: "pipe",
    });
    const [stdout, stderr, exitCode] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ]);
    expect(exitCode).toBe(0);
    expect(stdout).toContain("ok cutover-drain-order-script-check");
    expect(stderr).toContain("cutover complete active_slot=b");
  }, 15000);

  it("passes the cutover rollback script check", async () => {
    const scriptPath = join(
      import.meta.dir,
      "rolling-backend.cutover-rollback.test.sh",
    );
    chmodSync(scriptPath, 0o755);
    const proc = Bun.spawn(["bash", scriptPath], {
      cwd: repoRoot,
      stderr: "pipe",
      stdout: "pipe",
    });
    const [stdout, stderr, exitCode] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ]);
    expect(exitCode).toBe(0);
    expect(stdout).toContain("ok cutover-rollback-script-check");
    expect(stderr).toContain(
      "rollback active_slot=b after unstable proxy health",
    );
  }, 15000);

  it("passes the legacy-to-proxy migration script check", async () => {
    const scriptPath = join(
      import.meta.dir,
      "rolling-backend.migration.test.sh",
    );
    chmodSync(scriptPath, 0o755);
    const proc = Bun.spawn(["bash", scriptPath], {
      cwd: repoRoot,
      stderr: "pipe",
      stdout: "pipe",
    });
    const [stdout, stderr, exitCode] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ]);
    expect(exitCode).toBe(0);
    expect(stdout).toContain("ok legacy-proxy-migration-script-check");
    expect(stderr).toBe("");
  });

  it("prunes unused images around update so release tags cannot fill the disk", () => {
    const helper = readRepoFile("self-host/compass");
    const updateBlock = helper.slice(helper.indexOf("\n  update)"));

    expect(helper).toContain("prune_unused_images");
    expect(helper).toContain("timeout 120 docker image prune -af");
    expect(updateBlock).toContain("compose logs --tail=100 mongo backend-a");
  });

  it("applies the selfhosted mongo overlay when the selfhosted profile is active", () => {
    const helper = readRepoFile("self-host/compass");

    expect(helper).toContain("compose.selfhosted.yaml");
    expect(helper).toContain("*,selfhosted,*)");
  });
});

describe("staging deploy workflow", () => {
  it("always passes COMPOSE_PROFILES including sync to compass update", () => {
    const workflow = readRepoFile(".github/workflows/_deploy-environment.yml");

    // Booking and sync are required, so the deploy never falls back to an
    // unscoped `./compass update` that could omit them when an explicit
    // COMPOSE_PROFILES var (e.g. `selfhosted`) is set.
    expect(workflow).toContain(
      'DEPLOY_PROFILES="$'.concat(
        "{COMPOSE_PROFILES:+$",
        '{COMPOSE_PROFILES},}booking,sync"',
      ),
    );
    expect(workflow).toContain(
      "cd ~/compass && COMPOSE_PROFILES='$" +
        "{DEPLOY_PROFILES}' ./compass update",
    );
    expect(workflow).not.toContain('if [ -n "$DEPLOY_PROFILES" ]; then');
  });

  it("derives runtime.nodeEnv from the GitHub Environment instead of hardcoding production", () => {
    // 2026-08-01: this was unconditionally "production" for every GitHub
    // Environment, including staging-cloud and staging-selfhosted. Staging
    // told its own telemetry (and any prod-scoped alert reading it) that it
    // was production, which silently polluted health signals with an idle
    // environment's data alongside the real thing.
    const workflow = readRepoFile(".github/workflows/_deploy-environment.yml");

    expect(workflow).not.toContain("'  nodeEnv: production'");
    expect(workflow).toContain('"  nodeEnv: ${NODE_ENV}"');
    expect(workflow).toContain('NODE_ENV="production"');
    expect(workflow).toContain('NODE_ENV="staging"');
  });

  it("copies self-host orchestration from the workflow ref instead of curling raw GitHub", () => {
    const workflow = readRepoFile(".github/workflows/_deploy-environment.yml");

    expect(workflow).toContain("path: deploy-overlay");
    expect(workflow).toContain("apps/booking-web/Dockerfile");
    expect(workflow).toContain(
      'ORCHESTRATION_DIR="$GITHUB_WORKSPACE/deploy-overlay/self-host"',
    );
    expect(workflow).toContain(
      'scp -i ~/.ssh/staging_key "$ORCHESTRATION_DIR/compose.yaml"',
    );
    expect(workflow).not.toContain("raw.githubusercontent.com");
  });

  it("updates the stack in place without tearing down data services first", () => {
    const workflow = readRepoFile(".github/workflows/_deploy-environment.yml");

    expect(workflow).not.toContain(
      "docker compose --project-name compass -f compose.yaml down",
    );
  });

  it("deploys the selfhosted mongo overlay alongside the base compose file", () => {
    const workflow = readRepoFile(".github/workflows/_deploy-environment.yml");

    expect(workflow).toContain(
      'scp -i ~/.ssh/staging_key "$ORCHESTRATION_DIR/compose.selfhosted.yaml"',
    );
  });

  it("writes Microsoft, Apple, and credential encryption keys when present", () => {
    const workflow = readRepoFile(".github/workflows/_deploy-environment.yml");

    expect(workflow).toContain(
      "MICROSOFT_CLIENT_ID: $".concat("{{ vars.MICROSOFT_CLIENT_ID }}"),
    );
    expect(workflow).toContain(
      "MICROSOFT_CLIENT_SECRET: $".concat(
        "{{ secrets.MICROSOFT_CLIENT_SECRET }}",
      ),
    );
    expect(workflow).toContain(
      "APPLE_SIGNIN_PRIVATE_KEY: $".concat(
        "{{ secrets.APPLE_SIGNIN_PRIVATE_KEY }}",
      ),
    );
    expect(workflow).toContain(
      "SYNC_CREDENTIAL_ENCRYPTION_KEY: $".concat(
        "{{ secrets.SYNC_CREDENTIAL_ENCRYPTION_KEY }}",
      ),
    );
    expect(workflow).toContain("'microsoft:'");
    expect(workflow).toContain("'apple:'");
    expect(workflow).toContain(
      'credentialEncryptionKey: \\"$'.concat(
        '{SYNC_CREDENTIAL_ENCRYPTION_KEY}\\"',
      ),
    );
    expect(workflow).toContain("APPLE_PK_YAML=");
    expect(workflow).not.toContain("GCAL_NOTIFICATION_TOKEN");
    expect(workflow).not.toContain("notificationToken");
    expect(workflow).not.toContain("channelExpirationMin");
  });

  it("binds Stripe secrets directly and only writes the stripe block on hosted cloud", () => {
    const workflow = readRepoFile(".github/workflows/_deploy-environment.yml");

    expect(workflow).toContain(
      "STRIPE_SECRET_KEY: $".concat("{{ secrets.STRIPE_SECRET_KEY }}"),
    );
    expect(workflow).toContain(
      "STRIPE_WEBHOOK_SECRET: $".concat("{{ secrets.STRIPE_WEBHOOK_SECRET }}"),
    );
    expect(workflow).toContain(
      "STRIPE_PRICE_ID: $".concat("{{ secrets.STRIPE_PRICE_ID }}"),
    );
    expect(workflow).toContain(
      "STRIPE_PUBLISHABLE_KEY: $".concat("{{ vars.STRIPE_PUBLISHABLE_KEY }}"),
    );
    expect(workflow).not.toContain("&& secrets.STRIPE_SECRET_KEY ||");
    expect(workflow).toContain("'stripe:'");
    expect(workflow).toContain("publishableKey:");
    expect(workflow).toContain("deploy-write-stripe-synthetic-discount.sh");
    expect(workflow).toContain(
      "STRIPE_SYNTHETIC_JOURNEY_DISCOUNT_ID: $".concat(
        "{{ secrets.STRIPE_SYNTHETIC_JOURNEY_DISCOUNT_ID }}",
      ),
    );
    expect(workflow).toContain("staging-selfhosted must omit this block");
  });

  it("binds email secrets directly and only writes the email block on hosted cloud", () => {
    const workflow = readRepoFile(".github/workflows/_deploy-environment.yml");

    expect(workflow).toContain(
      "EMAIL_API_KEY: $".concat("{{ secrets.EMAIL_API_KEY }}"),
    );
    expect(workflow).toContain(
      "EMAIL_WEBHOOK_SECRET: $".concat("{{ secrets.EMAIL_WEBHOOK_SECRET }}"),
    );
    expect(workflow).not.toContain("&& secrets.EMAIL_API_KEY ||");
    expect(workflow).toContain("deploy-write-email-block.sh");
    expect(workflow).toContain("Email config: omitting email block");
  });

  it("runs the boot-size check with the same deploy-shaped config as Dockerfile.web", () => {
    const bootBundle = readRepoFile(".github/workflows/boot-bundle.yml");
    const bootConfig = readRepoFile(".github/perf/compass.boot-size.yaml");
    const dockerfile = readRepoFile(".github/docker/Dockerfile.web");

    expect(bootBundle).toContain(".github/perf/run-boot-size-check.sh");
    expect(bootConfig).toContain("nodeEnv: staging");
    expect(bootConfig).toContain("posthog:");
    expect(dockerfile).toContain("nodeEnv: ${NODE_ENV}");
    expect(dockerfile).toContain("'posthog:'");
    // The image must build with its own deploy compass.yaml. The boot-size
    // script swaps in placeholder config (fake API URL and PostHog key).
    expect(dockerfile).toContain(
      "RUN cd apps/calendar-web && bun run build.ts",
    );
    expect(dockerfile).not.toContain("RUN .github/perf/run-boot-size-check.sh");
    expect(dockerfile).not.toContain("COMPASS_CONFIG_FILE");
  });

  it("builds cloud deploy web images from a GitHub-only Dockerfile with PostHog config", () => {
    const workflow = readRepoFile(".github/workflows/_deploy-environment.yml");
    const dockerfile = readRepoFile(".github/docker/Dockerfile.web");

    expect(workflow).toContain("file: .github/docker/Dockerfile.web");
    expect(workflow).toContain("POSTHOG_KEY=$");
    expect(workflow).toContain("POSTHOG_HOST=$");
    // The web image takes its config as plain build args, never as an encoded
    // blob. Asserted on the config variable rather than on the word "base64",
    // which also appears in the SYNC_CREDENTIAL_ENCRYPTION_KEY help text and
    // has nothing to do with how the image is built.
    expect(workflow).not.toContain("BUILD_CONFIG");
    expect(dockerfile).toContain("ARG POSTHOG_KEY=");
    expect(dockerfile).toContain("ARG POSTHOG_HOST=");
    expect(dockerfile).toContain("'posthog:'");
  });

  it("always configures sync and fails early when required secrets are missing", () => {
    const workflow = readRepoFile(".github/workflows/_deploy-environment.yml");

    expect(workflow).toContain(
      "SYNC_MONGO_URI: $".concat("{{ secrets.SYNC_MONGO_URI }}"),
    );
    expect(workflow).toContain(
      "SYNC_INTERNAL_AUTH_TOKEN: $".concat(
        "{{ secrets.SYNC_INTERNAL_AUTH_TOKEN }}",
      ),
    );
    // Sync is required (#2480): missing auth token aborts before compose starts.
    expect(workflow).toContain('if [ -z "$SYNC_INTERNAL_AUTH_TOKEN" ]; then');
    expect(workflow).toContain("Deploy requires SYNC_INTERNAL_AUTH_TOKEN");
    // Cloud still needs an isolated SYNC_MONGO_URI; selfhosted derives one
    // from the bundled mongo, matching install.sh / compass.example.yaml.
    expect(workflow).toContain("Cloud deploy requires SYNC_MONGO_URI");
    expect(workflow).toContain(
      "mongodb://compass:$".concat(
        "{MONGO_PASSWORD}@mongo:27017/compass_sync?authSource=admin&replicaSet=rs0",
      ),
    );
    expect(workflow).toContain('SYNC_ENFORCE_LEAST_PRIVILEGE="false"');
    // Sync config + profile are unconditional — never skip and leave the
    // backend without SYNC_SERVICE_URL / SYNC_INTERNAL_AUTH_TOKEN.
    expect(workflow).not.toContain("SYNC_ENABLED=");
    expect(workflow).not.toContain("skipping sync");
    expect(workflow).toContain("'sync:'");
    expect(workflow).toContain('mongoUri: \\"$'.concat('{SYNC_MONGO_URI}\\"'));
    expect(workflow).toContain(
      "enforceLeastPrivilege: $".concat("{SYNC_ENFORCE_LEAST_PRIVILEGE}"),
    );
    expect(workflow).toContain('serviceUrl: "http://sync:3010"');
    expect(workflow).toContain(
      "SYNC_EXECUTION: $".concat("{{ vars.SYNC_EXECUTION }}"),
    );
    expect(workflow).toContain(
      'DEPLOY_PROFILES="$'.concat(
        "{COMPOSE_PROFILES:+$",
        '{COMPOSE_PROFILES},}booking,sync"',
      ),
    );
  });

  it("deploys booking-web to staging without calling the full calendar deploy workflow", () => {
    const stagingBooking = readRepoFile(
      ".github/workflows/deploy-staging-booking-web.yml",
    );
    const bookingDeploy = readRepoFile(
      ".github/workflows/_deploy-booking-web-environment.yml",
    );

    expect(stagingBooking).toContain(
      "uses: ./.github/workflows/_deploy-booking-web-environment.yml",
    );
    expect(stagingBooking).not.toContain("_deploy-environment.yml");
    expect(bookingDeploy).toContain(
      "switchbacktech/compass-booking-web:${{ inputs.environment }}-",
    );
    expect(bookingDeploy).toContain("file: apps/booking-web/Dockerfile");
    expect(bookingDeploy).toContain("POSTHOG_KEY=$");
    expect(bookingDeploy).toContain("POSTHOG_HOST=$");
    expect(bookingDeploy).toContain("./compass update-booking-web");

    const bookingDockerfile = readRepoFile("apps/booking-web/Dockerfile");
    expect(bookingDockerfile).toContain("ARG POSTHOG_KEY=");
    expect(bookingDockerfile).toContain("ARG POSTHOG_HOST=");
  });

  it("can run a save-loop proof against cloud or selfhosted staging", () => {
    const workflow = readRepoFile(".github/workflows/deploy-staging.yml");

    expect(workflow).toContain("run_save_loop_proof");
    expect(workflow).toContain("save_loop_proof_target");
    expect(workflow).toContain("staging-selfhosted");
    expect(workflow).toContain("save-loop-bootstrap");
    expect(workflow).toContain("save-loop-during-deploy");
    expect(workflow).toContain("https://selfhosted.compasscalendar.com");
    expect(workflow).toContain(".github/scripts/deploy-save-loop.sh");
    expect(workflow).toContain("always()");
  });

  it("re-resolves api-proxy backend upstream via Docker DNS", () => {
    const nginx = readRepoFile("self-host/api-proxy/nginx.conf");
    const upstream = readRepoFile("self-host/api-proxy/active-backend.conf");
    const rolling = readRepoFile("self-host/rolling-backend.sh");

    expect(nginx).toContain("resolver 127.0.0.11");
    expect(nginx).toContain("worker_shutdown_timeout 30s");
    expect(nginx).toContain("proxy_connect_timeout 5s");
    expect(nginx).toContain(
      "proxy_next_upstream error timeout http_502 http_503 http_504",
    );
    expect(nginx).toContain("proxy_pass http://$backend_upstream");
    expect(upstream).toContain("set $backend_upstream backend-a:3000");
    expect(rolling).toContain("sync_api_proxy_after_deploy");
    expect(rolling).toContain("nginx -s reload");
    expect(rolling).toContain("--force-recreate --no-deps api-proxy");
    expect(rolling).toContain("wait_for_proxy_health_stable");
    expect(rolling).toContain("reload_api_proxy_for_cutover");
    expect(rolling).toContain("ensure_serving_slot_unchanged");
    expect(rolling).toContain("wait_for_backend_slot_drain");
    expect(rolling).toContain("COMPASS_BACKEND_DRAIN_TIMEOUT_SEC:-30");
    expect(rolling).toContain("--no-recreate api-proxy");
    expect(rolling).toContain("compass-backend-cutover:");
    expect(rolling).toContain("stopping backend-");
    expect(rolling).toContain("cutover complete active_slot=");
  });

  it("runs deploy health checks after each staging deploy", () => {
    const workflow = readRepoFile(".github/workflows/deploy-staging.yml");

    expect(workflow).toContain(
      "uses: ./.github/workflows/deploy-health-check.yml",
    );
    expect(workflow).toContain("needs: deploy-cloud");
    expect(workflow).toContain("environment: staging-cloud");
    expect(workflow).toContain("profile: cloud");
    expect(workflow).toContain("needs: deploy-selfhosted");
    expect(workflow).toContain("environment: staging-selfhosted");
    expect(workflow).toContain("profile: selfhosted");
  });

  it("deploys production after staging passes, or by hand, with cloud health checks", () => {
    const workflow = readRepoFile(".github/workflows/deploy-production.yml");
    const release = readRepoFile(".github/workflows/release-on-main.yml");

    expect(workflow).toContain("workflow_dispatch:");
    expect(workflow).toContain("workflow_call:");
    expect(release).toContain(
      "uses: ./.github/workflows/deploy-production.yml",
    );
    expect(release).toMatch(/deploy-production:[\s\S]*- deploy-staging/);
    expect(workflow).toContain(
      "uses: ./.github/workflows/_deploy-environment.yml",
    );
    expect(workflow).toContain("environment: production");
    expect(workflow).toContain(
      "uses: ./.github/workflows/deploy-health-check.yml",
    );
    expect(workflow).toContain("needs: deploy");
    expect(workflow).toContain("profile: cloud");
  });

  it("provides a reusable deploy health check workflow with Discord failure alerts", () => {
    const workflow = readRepoFile(".github/workflows/deploy-health-check.yml");

    expect(workflow).toContain("workflow_call:");
    expect(workflow).toContain("tag:");
    expect(workflow).toContain("environment:");
    expect(workflow).toContain("profile:");
    expect(workflow).toContain("DISCORD_DEPLOY_WEBHOOK_URL");
    expect(workflow).toContain(
      "EXPECTED_VERSION: $".concat("{{ inputs.tag }}"),
    );
    expect(workflow).toContain(".github/scripts/deploy-health-check.sh");
  });
});

describe("deploy health check script", () => {
  it("fails deploy health when public version.json does not match the release", () => {
    const script = readRepoFile(".github/scripts/deploy-health-check.sh");

    expect(script).toContain(
      'run_check "public-frontend-version" check_public_frontend_version',
    );
    expect(script).toContain(
      'run_check "loopback-web-version" remote_check_loopback_web_version',
    );
    expect(script).not.toContain(
      "validate_frontend_version >/tmp/compass-frontend-version-check.log 2>&1 || true",
    );
  });

  it("accepts an HTML frontend response", async () => {
    const dir = makeTempDir();
    const bodyPath = join(dir, "frontend.html");
    const headersPath = join(dir, "headers.txt");
    writeFileSync(bodyPath, "<!doctype html><html><body>Compass</body></html>");
    writeFileSync(headersPath, "HTTP/2 200\r\ncontent-type: text/html\r\n");

    const result = await runHealthScript(["validate-frontend"], {
      FRONTEND_BODY_FILE: bodyPath,
      FRONTEND_HEADERS_FILE: headersPath,
    });

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain("frontend-http");
  });

  it("rejects a non-2xx frontend response", async () => {
    const dir = makeTempDir();
    const bodyPath = join(dir, "frontend.html");
    const headersPath = join(dir, "headers.txt");
    writeFileSync(bodyPath, "<!doctype html><html><body>Compass</body></html>");
    writeFileSync(headersPath, "HTTP/2 503\r\ncontent-type: text/html\r\n");

    const result = await runHealthScript(["validate-frontend"], {
      FRONTEND_BODY_FILE: bodyPath,
      FRONTEND_HEADERS_FILE: headersPath,
    });

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain("frontend-http");
  });

  it("rejects a non-HTML frontend response", async () => {
    const dir = makeTempDir();
    const bodyPath = join(dir, "frontend.json");
    const headersPath = join(dir, "headers.txt");
    writeFileSync(bodyPath, '{"ok":true}');
    writeFileSync(
      headersPath,
      "HTTP/2 200\r\ncontent-type: application/json\r\n",
    );

    const result = await runHealthScript(["validate-frontend"], {
      FRONTEND_BODY_FILE: bodyPath,
      FRONTEND_HEADERS_FILE: headersPath,
    });

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain("frontend-content-type");
  });

  it("rejects an empty frontend response body", async () => {
    const dir = makeTempDir();
    const bodyPath = join(dir, "frontend.html");
    const headersPath = join(dir, "headers.txt");
    writeFileSync(bodyPath, "");
    writeFileSync(headersPath, "HTTP/2 200\r\ncontent-type: text/html\r\n");

    const result = await runHealthScript(["validate-frontend"], {
      FRONTEND_BODY_FILE: bodyPath,
      FRONTEND_HEADERS_FILE: headersPath,
    });

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain("frontend-body");
  });

  it("accepts a frontend version response that matches the release tag", async () => {
    const dir = makeTempDir();
    const bodyPath = join(dir, "version.json");
    writeFileSync(bodyPath, '{"version":"0.5.27"}');

    const result = await runHealthScript(["validate-frontend-version"], {
      FRONTEND_VERSION_BODY_FILE: bodyPath,
      RELEASE_TAG: "v0.5.27",
    });

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain("frontend-version");
  });

  it("rejects a frontend version response that does not match the release tag", async () => {
    const dir = makeTempDir();
    const bodyPath = join(dir, "version.json");
    writeFileSync(bodyPath, '{"version":"0.5.26"}');

    const result = await runHealthScript(["validate-frontend-version"], {
      FRONTEND_VERSION_BODY_FILE: bodyPath,
      RELEASE_TAG: "v0.5.27",
    });

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain("frontend-version");
    expect(result.stderr).toContain("expected 0.5.27, got 0.5.26");
  });

  it("uses the sync profile for cloud deployments", async () => {
    const result = await runHealthScriptFunction("remote_compose_prefix", {
      PROFILE: "cloud",
    });

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain("COMPOSE_PROFILES=sync");
  });

  it("uses selfhosted and sync profiles for selfhosted deployments", async () => {
    const result = await runHealthScriptFunction("remote_compose_prefix", {
      PROFILE: "selfhosted",
    });

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain("COMPOSE_PROFILES=selfhosted,sync");
    expect(result.stdout).toContain("docker compose --project-name compass");
  });

  it("joins BACKEND_API_URL onto /config the same way as /health", () => {
    const script = readRepoFile(".github/scripts/deploy-health-check.sh");

    expect(script).toContain('url="${BACKEND_API_URL%/}/health"');
    expect(script).toContain('url="${BACKEND_API_URL%/}/config"');
    expect(script).not.toContain('url="${BACKEND_API_URL%/}/api/config"');
  });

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
          SSH_TARGET: "",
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
