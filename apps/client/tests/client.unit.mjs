import assert from "node:assert/strict";
import test from "node:test";
import { createClient } from "../src/api.ts";
import { uploadPhotos } from "../src/upload.ts";

const id = "12345678-1234-4234-8234-123456789012";
const secondId = "12345678-1234-4234-8234-123456789013";

test("uses the same-origin session and validates the actual create-item contract", async () => {
  const calls = [];
  const api = createClient(async (path, init) => {
    calls.push({ path, init });
    if (path.includes("get-session"))
      return Response.json({ user: { id: "fixture-user", emailVerified: true } });
    return Response.json({ id, revision: 8 }, { status: 201 });
  });
  assert.equal((await api.session()).id, "fixture-user");
  assert.equal(
    (await api.createItem(7, { name: "衬衫", typeId: "top_shirt", imageIds: [id] })).id,
    id,
  );
  assert.equal(calls[0].path, "/api/auth/get-session?disableCookieCache=true");
  assert.equal(calls[0].init.cache, "no-store");
  assert.equal(calls[0].init.redirect, "error");
  assert.equal(calls[1].path, "/api/items");
  assert.equal(JSON.parse(calls[1].init.body).revision, 7);
  assert.throws(() => api.createItem(7, { name: "", typeId: "top_shirt", imageIds: [] }));
  assert.equal(calls.length, 2);
});

test("retrying a failed upload skips previously confirmed photos", async () => {
  const calls = [];
  let firstFailure = true;
  const api = {
    async allocateAsset() {
      const allocated = calls.length === 0 ? id : secondId;
      calls.push(["allocate", allocated]);
      return allocated;
    },
    async uploadAsset(assetId) {
      calls.push(["upload", assetId]);
      if (assetId === secondId && firstFailure) {
        firstFailure = false;
        throw Error("offline");
      }
      return assetId;
    },
    async hasAsset() {
      return false;
    },
  };
  const bytes = new Uint8Array([255, 216, 255, 217]);
  const photos = [
    { key: "first", bytes },
    { key: "second", bytes },
  ];
  const save = (key, patch) =>
    Object.assign(
      photos.find((photo) => photo.key === key),
      patch,
    );
  const signal = new AbortController().signal;
  await assert.rejects(uploadPhotos(api, photos, save, signal), /offline/);
  assert.deepEqual(await uploadPhotos(api, photos, save, signal), [id, secondId]);
  assert.deepEqual(calls, [
    ["allocate", id],
    ["upload", id],
    ["allocate", secondId],
    ["upload", secondId],
    ["upload", secondId],
  ]);
});

test("a lost upload response is reconciled at the original asset URL", async () => {
  const api = {
    async allocateAsset() {
      assert.fail("already allocated");
    },
    async uploadAsset() {
      assert.fail("already uploaded");
    },
    async hasAsset(assetId) {
      assert.equal(assetId, id);
      return true;
    },
  };
  const ids = await uploadPhotos(
    api,
    [{ key: "first", slot: id, bytes: new Uint8Array([1]) }],
    () => {},
    new AbortController().signal,
  );
  assert.deepEqual(ids, [id]);
});
