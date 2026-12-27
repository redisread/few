import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const iosPath = new URL(
  "../apps/client/native/ios/Sources/PaletteTransport.swift",
  import.meta.url,
);
const androidPath = new URL(
  "../apps/client/native/android/app/src/main/java/com/jiahongw/palette/dev/PaletteTransport.java",
  import.meta.url,
);

test("native transports accept the HTTPS Better Auth session cookie", async () => {
  const [ios, android] = await Promise.all([
    readFile(iosPath, "utf8"),
    readFile(androidPath, "utf8"),
  ]);

  assert.match(ios, /name == "better-auth\.session_token"/);
  assert.match(ios, /name == "__Secure-better-auth\.session_token"/);
  assert.match(ios, /scheme\?\.lowercased\(\) == "https"/);
  assert.match(android, /"__Secure-" \+ COOKIE/);
  assert.match(android, /ORIGIN\.startsWith\("https:\/\/"\)/);
  assert.match(android, /HttpOnly/);
});
