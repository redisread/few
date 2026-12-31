import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { classifyCiScope, isDocsOnlyPath } from "./ci-scope.mjs";

const scriptPath = fileURLToPath(new URL("./ci-scope.mjs", import.meta.url));

test("isDocsOnlyPath accepts markdown outside .github", () => {
  assert.equal(isDocsOnlyPath("README.md"), true);
  assert.equal(isDocsOnlyPath("AGENTS.md"), true);
  assert.equal(isDocsOnlyPath("docs/development.md"), true);
  assert.equal(isDocsOnlyPath("docs/nested/guide.MD"), true);
  assert.equal(isDocsOnlyPath("apps/mobile/README.md"), true);
});

test("isDocsOnlyPath rejects code, config, workflows, assets, and unsafe paths", () => {
  const rejected = [
    "",
    " README.md",
    "README.md ",
    "/README.md",
    "../README.md",
    "docs/../src/index.ts",
    "docs\\guide.md",
    "docs/guide.md\n",
    ".github/README.md",
    ".github/workflows/ci.yml",
    ".github/scripts/ci-scope.mjs",
    "package.json",
    "pnpm-lock.yaml",
    "wrangler.jsonc",
    "playwright.config.ts",
    "apps/web/src/main.tsx",
    "apps/server/src/index.ts",
    "packages/db/migrations/0001_init.sql",
    "scripts/toolchain.mjs",
    "docs/diagram.png",
    "docs/notes.txt",
    "design/logo.svg",
  ];
  for (const file of rejected) {
    assert.equal(isDocsOnlyPath(file), false, `expected reject for ${JSON.stringify(file)}`);
  }
});

test("classifyCiScope fails closed for non-PR events, missing diff, or mixed changes", () => {
  assert.deepEqual(classifyCiScope({ eventName: "push", files: ["README.md"] }), {
    full: true,
    reason: "event:push",
  });
  assert.deepEqual(classifyCiScope({ eventName: "workflow_dispatch", files: ["README.md"] }), {
    full: true,
    reason: "event:workflow_dispatch",
  });
  assert.deepEqual(classifyCiScope({ eventName: "", files: ["README.md"] }), {
    full: true,
    reason: "event:unknown",
  });
  assert.deepEqual(classifyCiScope({ eventName: "pull_request", diffError: "git-diff-128" }), {
    full: true,
    reason: "diff-error:git-diff-128",
  });
  assert.deepEqual(classifyCiScope({ eventName: "pull_request", files: [] }), {
    full: true,
    reason: "empty-diff",
  });
  assert.deepEqual(
    classifyCiScope({ eventName: "pull_request", files: ["README.md", "apps/web/index.html"] }),
    { full: true, reason: "code-change:apps/web/index.html" },
  );
  assert.deepEqual(
    classifyCiScope({ eventName: "pull_request", files: ["README.md", "docs/development.md"] }),
    { full: false, reason: "docs-only:2" },
  );
});

test("CLI handles docs-only, rename-to-md, non-PR, and invalid SHA in a real git repo", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "few-ci-scope-"));
  const outputFile = path.join(dir, "github-output");
  const git = (...args) =>
    execFileSync("git", args, { cwd: dir, encoding: "utf8" }).trim();
  const runCli = (env) => {
    writeFileSync(outputFile, "");
    execFileSync(process.execPath, [scriptPath], {
      cwd: dir,
      env: { ...process.env, GITHUB_OUTPUT: outputFile, ...env },
      encoding: "utf8",
    });
    return readFileSync(outputFile, "utf8");
  };

  try {
    git("init", "-b", "main");
    git("config", "user.email", "ci-test@example.invalid");
    git("config", "user.name", "CI Test");
    mkdirSync(path.join(dir, "docs"), { recursive: true });
    writeFileSync(path.join(dir, "README.md"), "# init\n");
    writeFileSync(path.join(dir, "index.js"), "export const x = 1;\n");
    git("add", ".");
    git("commit", "-m", "init");
    const baseSha = git("rev-parse", "HEAD");

    // Docs-only commit
    writeFileSync(path.join(dir, "docs", "guide.md"), "# guide\n");
    git("add", "docs/guide.md");
    git("commit", "-m", "docs");
    const docsSha = git("rev-parse", "HEAD");
    assert.match(
      runCli({ GITHUB_EVENT_NAME: "pull_request", BASE_SHA: baseSha, HEAD_SHA: docsSha }),
      /^full=false\nreason=docs-only:1\n$/,
    );

    // Push event must still run full CI even on docs-only commit
    assert.match(
      runCli({ GITHUB_EVENT_NAME: "push", BASE_SHA: baseSha, HEAD_SHA: docsSha }),
      /^full=true\nreason=event:push\n$/,
    );

    // Rename code file to .md must trigger full CI because --no-renames exposes index.js
    git("mv", "index.js", "docs/moved.md");
    git("commit", "-m", "rename");
    const renameSha = git("rev-parse", "HEAD");
    assert.match(
      runCli({ GITHUB_EVENT_NAME: "pull_request", BASE_SHA: docsSha, HEAD_SHA: renameSha }),
      /^full=true\nreason=code-change:index\.js\n$/,
    );

    // Invalid SHA fails closed
    assert.match(
      runCli({ GITHUB_EVENT_NAME: "pull_request", BASE_SHA: "bad", HEAD_SHA: renameSha }),
      /^full=true\nreason=diff-error:invalid-sha\n$/,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
