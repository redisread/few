import { spawn } from "node:child_process";

const runPnpm = (...args) => [process.execPath, ["scripts/run-toolchain.mjs", "pnpm", ...args]];

const lanes = [
  {
    name: "contracts",
    commands: [
      [process.execPath, ["--test", ".github/scripts/ci-scope.test.mjs"]],
      runPnpm("check:toolchain"),
      runPnpm("check:icons:web"),
      runPnpm("check:architecture"),
      [process.execPath, ["--test", "apps/mobile/tests/client.unit.mjs"]],
    ],
  },
  {
    name: "typecheck",
    commands: [runPnpm("typecheck")],
  },
  {
    name: "lint",
    commands: [runPnpm("lint")],
  },
  {
    name: "audit",
    commands: [runPnpm("audit", "--audit-level=high")],
  },
  {
    name: "build-deploy",
    commands: [runPnpm("build"), runPnpm("check:deploy")],
  },
];

function runCommand(cmd, args) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, {
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    const chunks = [];
    child.stdout.on("data", (chunk) => chunks.push(chunk));
    child.stderr.on("data", (chunk) => chunks.push(chunk));
    child.on("error", (error) => {
      resolve({ status: 1, output: `${error.message}\n` });
    });
    child.on("close", (code) => {
      resolve({ status: code ?? 1, output: Buffer.concat(chunks).toString("utf8") });
    });
  });
}

async function runLane(lane) {
  const startedAt = Date.now();
  const outputs = [];
  for (const [cmd, args] of lane.commands) {
    outputs.push(`$ ${cmd} ${args.join(" ")}\n`);
    const result = await runCommand(cmd, args);
    outputs.push(result.output);
    if (result.status !== 0) {
      return {
        name: lane.name,
        ok: false,
        status: result.status,
        elapsedMs: Date.now() - startedAt,
        output: outputs.join(""),
      };
    }
  }
  return {
    name: lane.name,
    ok: true,
    status: 0,
    elapsedMs: Date.now() - startedAt,
    output: outputs.join(""),
  };
}

const overallStart = Date.now();
const results = await Promise.all(
  lanes.map(async (lane) => {
    const res = await runLane(lane);
    const secs = (res.elapsedMs / 1000).toFixed(1);
    const marker = res.ok ? "PASS" : `FAIL (exit ${res.status})`;
    process.stdout.write(`::group::${lane.name} — ${marker} (${secs}s)\n`);
    process.stdout.write(res.output);
    if (!res.output.endsWith("\n")) process.stdout.write("\n");
    process.stdout.write("::endgroup::\n");
    return res;
  }),
);

console.log("\n=== Parallel checks summary ===");
for (const res of results) {
  const secs = (res.elapsedMs / 1000).toFixed(1);
  console.log(`- ${res.name}: ${res.ok ? "PASS" : `FAIL (${res.status})`} in ${secs}s`);
}
console.log(`Total wall time: ${((Date.now() - overallStart) / 1000).toFixed(1)}s`);

if (results.some((res) => !res.ok)) {
  process.exitCode = 1;
}
