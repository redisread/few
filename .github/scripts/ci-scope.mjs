import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const SHA_PATTERN = /^[0-9a-f]{40}$/i;

export function isDocsOnlyPath(filePath) {
  if (typeof filePath !== "string" || filePath.length === 0) return false;
  if (filePath.trim() !== filePath) return false;
  if (filePath.startsWith("/") || filePath.includes("\\")) return false;
  if (/[\r\n\0]/.test(filePath)) return false;

  const segments = filePath.split("/");
  if (segments.some((segment) => segment === "" || segment === "." || segment === "..")) {
    return false;
  }

  // Workflows, templates, and CI scripts under .github/ must always trigger full CI.
  if (segments[0].toLowerCase() === ".github") return false;

  return filePath.toLowerCase().endsWith(".md");
}

export function classifyCiScope({ eventName, files, diffError } = {}) {
  if (eventName !== "pull_request") {
    return { full: true, reason: `event:${eventName || "unknown"}` };
  }
  if (diffError) {
    return { full: true, reason: `diff-error:${diffError}` };
  }
  if (!Array.isArray(files) || files.length === 0) {
    return { full: true, reason: "empty-diff" };
  }

  const nonDocs = files.filter((file) => !isDocsOnlyPath(file));
  if (nonDocs.length > 0) {
    return { full: true, reason: `code-change:${nonDocs[0]}` };
  }

  return { full: false, reason: `docs-only:${files.length}` };
}

function getChangedFiles(baseSha, headSha) {
  if (!SHA_PATTERN.test(baseSha || "") || !SHA_PATTERN.test(headSha || "")) {
    return { diffError: "invalid-sha" };
  }
  try {
    // --no-renames emits both old and new paths so moving code to *.md still triggers full CI.
    const raw = execFileSync(
      "git",
      ["diff", "--name-only", "--no-renames", "-z", baseSha, headSha],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    );
    const files = raw.split("\0").filter(Boolean);
    return { files };
  } catch (error) {
    const code = error && typeof error === "object" && "status" in error ? error.status : "exec";
    return { diffError: `git-diff-${code}` };
  }
}

function writeOutput(result) {
  const outputPath = process.env.GITHUB_OUTPUT;
  const lines = [
    `full=${result.full ? "true" : "false"}`,
    `reason=${String(result.reason).replace(/[\r\n]/g, " ")}`,
  ];
  if (outputPath) {
    appendFileSync(outputPath, `${lines.join("\n")}\n`);
  }
  console.log(lines.join(" "));
}

function main() {
  const eventName = process.env.GITHUB_EVENT_NAME || "";
  if (eventName !== "pull_request") {
    writeOutput(classifyCiScope({ eventName }));
    return;
  }
  const diff = getChangedFiles(process.env.BASE_SHA || "", process.env.HEAD_SHA || "");
  writeOutput(classifyCiScope({ eventName, ...diff }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
