import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { candidateOrigin } from "../scripts/https-candidate.mjs";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const [mode, candidateDist, candidateTls] = process.argv.slice(2);
if (mode && (mode !== "--https-candidate" || !candidateDist || !candidateTls)) {
  throw new Error("usage: run-registration-worker.mjs [--https-candidate BUNDLE TLS_DIRECTORY]");
}
const candidate = mode === "--https-candidate";
const secret = process.env.PALETTE_REGISTRATION_TEST_SECRET;
if (!secret || !/^[0-9a-f]{64}$/.test(secret)) {
  throw new Error("PALETTE_REGISTRATION_TEST_SECRET must be a random 32-byte hex value");
}
const tmp = await mkdtemp(join(tmpdir(), "palette-registration-worker-"));
let child;
let stopping = false;
function run(args, env = process.env) {
  if (stopping) return Promise.resolve();
  return new Promise((resolve, reject) => {
    child = spawn("corepack", ["pnpm", "exec", ...args], {
      cwd: root,
      detached: true,
      stdio: "inherit",
      env,
    });
    child.on("error", reject);
    child.on("close", (code, signal) => {
      if (code === 0 || signal === "SIGTERM" || signal === "SIGINT") resolve();
      else reject(new Error(`local test Worker exited (${code ?? signal})`));
    });
  });
}
function stop() {
  stopping = true;
  if (child?.pid && child.exitCode === null && child.signalCode === null) {
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch (error) {
      if (error.code !== "ESRCH") throw error;
    }
  }
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
try {
  const bindings = JSON.parse(await readFile(join(root, "wrangler.jsonc"), "utf8"));
  const config = join(tmp, "wrangler.json");
  await writeFile(
    config,
    JSON.stringify({
      name: "palette-nsh-registration-test",
      main: join(root, "tests/fixtures/nsh-registration-worker.ts"),
      compatibility_date: bindings.compatibility_date,
      compatibility_flags: bindings.compatibility_flags,
      d1_databases: bindings.d1_databases.map((database) => ({
        binding: database.binding,
        database_name: "palette-nsh-test",
        database_id: crypto.randomUUID(),
        migrations_dir: join(root, database.migrations_dir),
      })),
      r2_buckets: bindings.r2_buckets.map(({ binding }) => ({
        binding,
        bucket_name: "palette-nsh-test-images",
      })),
      assets: bindings.assets,
      vars: {
        ...bindings.vars,
        APP_URL: candidate ? candidateOrigin : "http://localhost:5191",
        EMAIL_TRANSPORT: "local",
      },
    }),
  );
  const state = join(tmp, "state");
  await run([
    "wrangler",
    "d1",
    "migrations",
    "apply",
    "DB",
    "--config",
    config,
    "--local",
    "--persist-to",
    state,
  ]);
  await writeFile(join(tmp, ".dev.vars"), `BETTER_AUTH_SECRET=${secret}\n`, { mode: 0o600 });
  await run(
    [
      "vite",
      "--config",
      "apps/client/tests/registration-vite.config.mjs",
      ...(candidate ? ["--mode", "nsh-candidate"] : []),
    ],
    {
      ...process.env,
      PALETTE_REGISTRATION_TEST_CONFIG: config,
      PALETTE_REGISTRATION_TEST_STATE: state,
      PALETTE_NSH_CANDIDATE_DIST: candidate ? resolve(candidateDist) : "",
      PALETTE_NSH_CANDIDATE_TLS: candidate ? resolve(candidateTls) : "",
    },
  );
} finally {
  await rm(tmp, { recursive: true, force: true });
}
