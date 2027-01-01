import assert from "node:assert/strict";
import test from "node:test";
import {
  buildRawUrl,
  markdownForImage,
  parseArgs,
  sanitizeFilename,
} from "./upload-pr-screenshot.mjs";

test("parseArgs accepts paths and optional upload metadata", () => {
  assert.deepEqual(
    parseArgs(["--pr", "91", "--prefix", "few-nav", "--gist=abc123", "/tmp/a.png", "/tmp/b.jpg"]),
    {
      paths: ["/tmp/a.png", "/tmp/b.jpg"],
      pr: "91",
      prefix: "few-nav",
      gist: "abc123",
    },
  );
});

test("parseArgs keeps option-looking paths after --", () => {
  assert.deepEqual(parseArgs(["--prefix", "shots", "--", "--image.png"]), {
    paths: ["--image.png"],
    pr: undefined,
    prefix: "shots",
    gist: undefined,
  });
});

test("parseArgs rejects missing paths and option values", () => {
  assert.throws(() => parseArgs([]), /one or more local image paths/);
  assert.throws(() => parseArgs(["--pr"]), /--pr requires a value/);
  assert.throws(() => parseArgs(["--unknown", "x.png"]), /Unknown option/);
});

test("sanitizeFilename produces a safe image filename", () => {
  assert.equal(sanitizeFilename("照片 01.PNG"), "01.png");
  assert.equal(sanitizeFilename("some result.webp"), "some-result.webp");
  assert.equal(sanitizeFilename("no-extension"), "no-extension.png");
});

test("buildRawUrl and markdownForImage create directly renderable Markdown", () => {
  const url = buildRawUrl({
    user: "redisread",
    gistId: "abc123",
    commitSha: "deadbeef",
    filename: "few-nav-01.png",
  });
  assert.equal(
    url,
    "https://gist.githubusercontent.com/redisread/abc123/raw/deadbeef/few-nav-01.png",
  );
  assert.equal(markdownForImage({ label: "iOS detail", url }), `![iOS detail](${url})`);
});
