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

test("reads outfit status and uses the opening revision to patch an outfit", async () => {
  const calls = [];
  const item = {
    id: secondId,
    name: "衬衫",
    typeId: "top_shirt",
    category: "top",
    colorName: null,
    colorHex: null,
    brand: null,
    priceFen: null,
    updatedAt: 7,
    imageId: null,
    cleared: true,
  };
  const outfit = {
    id,
    name: "通勤",
    status: "invalid",
    isFavorite: true,
    imageId: null,
    items: [item],
    missingGroups: [
      ["bottom", "shoes"],
      ["onepiece", "shoes"],
    ],
    revision: 7,
    createdAt: 1,
    updatedAt: 7,
  };
  const api = createClient(async (path, init) => {
    calls.push({ path, init });
    if (init.method === "PATCH" || init.method === "POST")
      return Response.json({ id, revision: 8 });
    if (path.includes("?")) {
      return Response.json({
        outfits: [outfit],
        revision: 7,
        nextCursor: null,
        counts: { total: 1, favorite: 1, valid: 0, invalid: 1, draft: 0 },
      });
    }
    return Response.json({ outfit });
  });
  const list = await api.outfits("favorite", "page+2");
  assert.equal(list.outfits[0].status, "invalid");
  assert.equal(list.outfits[0].items[0].cleared, true);
  assert.equal(
    new URL(calls[0].path, "https://local.invalid").searchParams.get("cursor"),
    "page+2",
  );
  assert.equal((await api.outfit(id)).revision, 7);
  await api.saveOutfit(id, 7, { name: "通勤", imageId: null, itemIds: [secondId] });
  assert.equal(calls[2].path, `/api/outfits/${id}`);
  assert.equal(calls[2].init.method, "PATCH");
  assert.equal(JSON.parse(calls[2].init.body).revision, 7);
  await api.saveOutfit(null, 7, { name: "", itemIds: [] });
  assert.equal(calls[3].init.method, "POST");
  assert.equal(JSON.parse(calls[3].init.body).outfit.name, "未命名穿搭");
});
