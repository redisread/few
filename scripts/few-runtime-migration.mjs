#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

const ACCOUNT_ID = "e3afbb613458022947cd9dc9f5bd6334";
const CURRENT = {
  worker: "palette",
  d1: "palette",
  d1Id: "f49b1de6-dd2f-49be-a31f-5bf05e37f59a",
  r2: "palette-images",
  host: "palette.jiahongw.com",
  email: "noreply@palette.jiahongw.com",
};
const PROPOSED = {
  worker: "few",
  d1: "few",
  d1Id: "TBD_AFTER_APPROVAL",
  r2: "few-images",
  host: "few.jiahongw.com",
  email: "noreply@few.jiahongw.com",
};
const D1_TABLES = [
  "account",
  "rate_limit",
  "session",
  "user",
  "verification",
  "wardrobe_revisions",
  "garment_types",
  "item_scenes",
  "item_seasons",
  "items",
  "scenes",
  "assets",
  "item_images",
  "outfit_images",
  "outfit_items",
  "outfits",
  "deletion_batches",
  "item_clearances",
  "item_deletions",
  "outfit_deletions",
  "demo_state",
];

const args = process.argv.slice(2);
const command = args[0] ?? "help";

function option(name, fallback) {
  const index = args.indexOf(name);
  return index === -1 ? fallback : args[index + 1];
}

function has(name) {
  return args.includes(name);
}

function fail(message) {
  console.error(`few-runtime-migration: ${message}`);
  process.exitCode = 1;
}

function printJson(value) {
  console.log(`${JSON.stringify(value, null, 2)}\n`);
}

function requireOption(name) {
  const value = option(name);
  if (!value) throw new Error(`missing ${name}`);
  return value;
}

function requireExecution(confirmText) {
  if (!has("--execute") || option("--confirm") !== confirmText) {
    throw new Error(
      `writes are disabled; add --execute --confirm ${confirmText} only after independent approval`,
    );
  }
}

function runWrangler(parameters) {
  const result = spawnSync("corepack", ["pnpm", "dlx", "wrangler@4.152.0", ...parameters], {
    encoding: "utf8",
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`wrangler exited with ${result.status}`);
}

async function sha256(filePath) {
  const bytes = await readFile(filePath);
  return createHash("sha256").update(bytes).digest("hex");
}

async function writeManifest(filePath, manifest) {
  const output = resolve(filePath);
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  console.log(output);
}

function targetConfig() {
  return {
    status: "proposed",
    warning: "Do not deploy until resource names, IDs and domains are approved and provisioned.",
    accountId: ACCOUNT_ID,
    worker: PROPOSED.worker,
    d1: { name: PROPOSED.d1, id: PROPOSED.d1Id, binding: "DB" },
    r2: { name: PROPOSED.r2, binding: "BUCKET" },
    host: PROPOSED.host,
    email: PROPOSED.email,
  };
}

async function d1Backup() {
  const output = resolve(requireOption("--out"));
  await mkdir(dirname(output), { recursive: true });
  runWrangler([
    "d1",
    "export",
    CURRENT.d1,
    "--remote",
    "--output",
    output,
    "--config",
    "wrangler.jsonc",
    "--env",
    "production",
    "--skip-confirmation",
  ]);
  await writeManifest(`${output}.manifest.json`, {
    kind: "few-d1-backup",
    createdAt: new Date().toISOString(),
    database: CURRENT,
    sqlFile: output,
    sha256: await sha256(output),
    tables: D1_TABLES,
  });
}

function d1CountSql() {
  return D1_TABLES.map(
    (table) => `SELECT '${table}' AS table_name, COUNT(*) AS row_count FROM \`${table}\``,
  ).join(" UNION ALL ");
}

function d1Counts() {
  const database = option("--database", CURRENT.d1);
  const env = option("--env", "production");
  runWrangler([
    "d1",
    "execute",
    database,
    "--remote",
    "--env",
    env,
    "--command",
    d1CountSql(),
    "--json",
    "--config",
    "wrangler.jsonc",
  ]);
}

function apiHeaders() {
  const token = process.env.CLOUDFLARE_API_TOKEN;
  if (!token) throw new Error("CLOUDFLARE_API_TOKEN is required for the read-only R2 manifest");
  return { Authorization: `Bearer ${token}` };
}

async function cloudflareJson(path, init = {}) {
  const response = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
    ...init,
    headers: { ...apiHeaders(), ...init.headers },
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || body?.success === false) {
    throw new Error(`Cloudflare API ${response.status}: ${JSON.stringify(body?.errors ?? body)}`);
  }
  return body;
}

async function r2List(bucket) {
  const objects = [];
  let cursor;
  do {
    const query = new URLSearchParams({ per_page: "1000" });
    if (cursor) query.set("cursor", cursor);
    const body = await cloudflareJson(
      `/accounts/${ACCOUNT_ID}/r2/buckets/${encodeURIComponent(bucket)}/objects?${query}`,
    );
    objects.push(...(body.result ?? []));
    cursor = body.result_info?.cursor || body.result_info?.next_cursor;
  } while (cursor);
  return objects.map((object) => ({
    key: object.key,
    size: object.size,
    etag: object.etag,
    uploaded: object.uploaded,
    checksums: object.checksums,
  }));
}

async function r2Manifest() {
  const bucket = option("--bucket", CURRENT.r2);
  const output = resolve(requireOption("--out"));
  const objects = await r2List(bucket);
  await writeManifest(output, {
    kind: "few-r2-object-manifest",
    createdAt: new Date().toISOString(),
    accountId: ACCOUNT_ID,
    bucket,
    objectCount: objects.length,
    totalBytes: objects.reduce((total, object) => total + Number(object.size ?? 0), 0),
    objects,
  });
}

async function r2Copy() {
  const source = option("--source", CURRENT.r2);
  const target = option("--target", PROPOSED.r2);
  const manifestPath = resolve(requireOption("--manifest"));
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  if (!has("--execute")) {
    printJson({ mode: "dry-run", source, target, objectCount: manifest.objects?.length ?? 0 });
    return;
  }
  requireExecution("COPY-R2");
  for (const object of manifest.objects ?? []) {
    const encodedKey = object.key.split("/").map(encodeURIComponent).join("/");
    const sourceResponse = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/r2/buckets/${encodeURIComponent(source)}/objects/${encodedKey}`,
      { headers: apiHeaders() },
    );
    if (!sourceResponse.ok)
      throw new Error(`could not read R2 object ${object.key}: ${sourceResponse.status}`);
    const bytes = await sourceResponse.arrayBuffer();
    const targetResponse = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/r2/buckets/${encodeURIComponent(target)}/objects/${encodedKey}`,
      { method: "PUT", headers: apiHeaders(), body: bytes },
    );
    if (!targetResponse.ok)
      throw new Error(`could not write R2 object ${object.key}: ${targetResponse.status}`);
  }
  console.log(`copied ${manifest.objects?.length ?? 0} objects from ${source} to ${target}`);
}

function dryRun() {
  printJson({
    mode: "dry-run",
    current: CURRENT,
    proposed: targetConfig(),
    commands: [
      "wrangler d1 export palette --remote --output <evidence>/palette.sql --config wrangler.jsonc --env production",
      "node scripts/few-runtime-migration.mjs d1-counts --database palette",
      "node scripts/few-runtime-migration.mjs r2-manifest --bucket palette-images --out <evidence>/palette-images.json",
      "node scripts/few-runtime-migration.mjs r2-copy --manifest <evidence>/palette-images.json --target few-images",
      "wrangler deploy --config <approved-few-config> --env production --dry-run",
      "curl --fail --silent --show-error https://few.jiahongw.com/api/health",
    ],
    prohibitedUntilApproval: [
      "resource creation",
      "D1 import",
      "R2 copy",
      "DNS changes",
      "mail changes",
      "resource deletion",
    ],
  });
}

function help() {
  console.log(
    `Usage: node scripts/few-runtime-migration.mjs <command>\n\nCommands:\n  inventory    Print current and proposed runtime identity values\n  dry-run      Print non-writing migration commands and target config\n  d1-backup    Export the current remote D1 and write a SHA-256 manifest\n  d1-counts    Run the read-only table-count query against a D1 database\n  r2-manifest  Write a read-only R2 object manifest using CLOUDFLARE_API_TOKEN\n  r2-copy      Dry-run an R2 copy; writes require --execute --confirm COPY-R2\n`,
  );
}

try {
  switch (command) {
    case "inventory":
      printJson({ current: CURRENT, proposed: targetConfig() });
      break;
    case "dry-run":
      dryRun();
      break;
    case "d1-backup":
      await d1Backup();
      break;
    case "d1-counts":
      d1Counts();
      break;
    case "r2-manifest":
      await r2Manifest();
      break;
    case "r2-copy":
      await r2Copy();
      break;
    default:
      help();
  }
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}
