#!/usr/bin/env node

import { execFile as execFileCallback } from "node:child_process";
import { copyFile, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execFile = promisify(execFileCallback);
export const GIST_DESCRIPTION = "few-pr-screenshots";
const IMAGE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp"]);
const GITHUB_NOREPLY = "41898282+github-actions[bot]@users.noreply.github.com";
const GIT_GH_CREDENTIAL_HELPER = "credential.helper=!gh auth git-credential";

export function parseArgs(argv) {
  const paths = [];
  const options = { gist: undefined, pr: undefined, prefix: "few-pr-screenshot" };
  let positionalOnly = false;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (positionalOnly || !arg.startsWith("--")) {
      paths.push(arg);
      continue;
    }
    if (arg === "--") {
      positionalOnly = true;
      continue;
    }
    const [flag, inlineValue] = arg.split("=", 2);
    if (!["--gist", "--pr", "--prefix"].includes(flag)) {
      if (flag === "--help") return { help: true };
      throw new Error(`Unknown option: ${flag}`);
    }
    const value = inlineValue ?? argv[++index];
    if (!value || value.startsWith("--")) throw new Error(`${flag} requires a value`);
    if (flag === "--gist") options.gist = value;
    else if (flag === "--pr") options.pr = value;
    else options.prefix = value;
  }

  if (paths.length === 0 && !options.help) {
    throw new Error("Provide one or more local image paths");
  }
  return { paths, ...options };
}

export function sanitizeFilename(value) {
  const originalExt = extname(value);
  const ext = originalExt.toLowerCase();
  const stem =
    basename(value, originalExt)
      .replace(/[^a-zA-Z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "screenshot";
  return `${stem}${IMAGE_EXTENSIONS.has(ext) ? ext : ".png"}`;
}

export function buildRawUrl({ user, gistId, commitSha, filename }) {
  if (!user || !gistId || !commitSha || !filename) throw new Error("Missing Gist URL component");
  return `https://gist.githubusercontent.com/${encodeURIComponent(user)}/${encodeURIComponent(gistId)}/raw/${encodeURIComponent(commitSha)}/${encodeURIComponent(filename)}`;
}

export function markdownForImage({ label, url }) {
  return `![${label}](${url})`;
}

function printHelp() {
  process.stdout.write(`Usage: node scripts/upload-pr-screenshot.mjs [options] <image...>\n\n`);
  process.stdout.write(
    "Upload screenshots to the shared public Few PR Gist and print renderable Markdown.\n\n",
  );
  process.stdout.write("Options:\n");
  process.stdout.write("  --pr <number>     Add the PR number to the uploaded filename prefix\n");
  process.stdout.write(
    "  --prefix <name>   Filename/alt-text prefix (default: few-pr-screenshot)\n",
  );
  process.stdout.write(
    "  --gist <id>       Use this Gist instead of finding/creating the shared Gist\n",
  );
}

async function run(command, args, options = {}) {
  const result = await execFile(command, args, {
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
    ...options,
  });
  return result.stdout.trim();
}

async function findOrCreateGist(explicitId, tempRoot) {
  if (explicitId) return explicitId;
  const pages = JSON.parse(await run("gh", ["api", "--paginate", "--slurp", "/gists"]));
  const gists = pages.flat();
  const existing = gists.find((gist) => gist.description === GIST_DESCRIPTION);
  if (existing?.id) return existing.id;

  const placeholder = join(tempRoot, "README.md");
  await writeFile(
    placeholder,
    "# Few PR screenshots\n\nManaged by scripts/upload-pr-screenshot.mjs.\n",
  );
  const created = await run("gh", [
    "gist",
    "create",
    "--public",
    "--desc",
    GIST_DESCRIPTION,
    placeholder,
  ]);
  const match = /gist\.github\.com\/[^/]+\/([a-f0-9]+)/i.exec(created);
  if (!match) throw new Error(`Unable to parse created Gist URL: ${created}`);
  return match[1];
}

async function validateImagePaths(paths) {
  const resolved = [];
  for (const input of paths) {
    const path = resolve(input);
    const ext = extname(path).toLowerCase();
    if (!IMAGE_EXTENSIONS.has(ext)) throw new Error(`Unsupported image extension: ${input}`);
    await readFile(path);
    resolved.push(path);
  }
  return resolved;
}

async function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  if (args.help) {
    printHelp();
    return;
  }

  const paths = await validateImagePaths(args.paths);
  const tempRoot = await mkdtemp(join(tmpdir(), "few-pr-screenshots-"));
  try {
    const gistId = await findOrCreateGist(args.gist, tempRoot);
    const cloneDir = join(tempRoot, "gist");
    await run("git", [
      "-c",
      GIT_GH_CREDENTIAL_HELPER,
      "clone",
      `https://gist.github.com/${gistId}.git`,
      cloneDir,
    ]);

    const timestamp = new Date()
      .toISOString()
      .replace(/[-:.TZ]/g, "")
      .slice(0, 14);
    const prefix = sanitizeFilename(args.pr ? `${args.prefix}-pr-${args.pr}` : args.prefix).replace(
      /\.[^.]+$/,
      "",
    );
    const uploaded = [];
    for (const [index, source] of paths.entries()) {
      const filename = `${prefix}-${timestamp}-${String(index + 1).padStart(2, "0")}-${sanitizeFilename(source)}`;
      await copyFile(source, join(cloneDir, filename));
      uploaded.push({ filename, label: `${args.prefix} ${index + 1}` });
    }

    await run("git", ["-C", cloneDir, "add", ...uploaded.map(({ filename }) => filename)]);
    await run("git", [
      "-C",
      cloneDir,
      "-c",
      "user.name=few-pr-screenshots",
      "-c",
      `user.email=${GITHUB_NOREPLY}`,
      "commit",
      "-m",
      `Upload Few PR screenshots ${timestamp}`,
    ]);
    await run("git", ["-c", GIT_GH_CREDENTIAL_HELPER, "-C", cloneDir, "push", "origin", "HEAD"]);

    const commitSha = await run("git", ["-C", cloneDir, "rev-parse", "HEAD"]);
    const user = await run("gh", ["api", "user", "--jq", ".login"]);
    const lines = [];
    for (const item of uploaded) {
      const url = buildRawUrl({ user, gistId, commitSha, filename: item.filename });
      const status = await run("curl", ["-fsSLI", "-o", "/dev/null", "-w", "%{http_code}", url]);
      if (status !== "200")
        throw new Error(`Screenshot URL did not return HEAD 200: ${url} (${status})`);
      lines.push(markdownForImage({ label: item.label, url }));
    }
    process.stdout.write(`${lines.join("\n")}\n`);
  } finally {
    await rm(tempRoot, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
