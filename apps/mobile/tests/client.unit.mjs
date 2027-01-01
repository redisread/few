import assert from "node:assert/strict";
import test from "node:test";
import { createClient } from "../src/api.ts";
import { originFromAddress } from "../src/connection-origin.ts";
import { formatCalendarDate, formatDateTime } from "../src/date-format.ts";
import { clearImageCache } from "../src/image-cache.ts";
import {
  canAdvanceAfterSceneCreation,
  emptyItemFields,
  itemFieldErrors,
  itemFields,
  parseItemFields,
} from "../src/items/edit-input.ts";
import { mergeItemFields } from "../src/items/edit-review.ts";
import { choicesForPlan } from "../src/items/type-choices.ts";
import { mergeCursorItems } from "../src/pagination.ts";
import { cropFrame, defaultCrop, landscapeAspect, photoPixelLength } from "../src/photo-crop.ts";
import { uploadPhotos } from "../src/upload.ts";

const id = "12345678-1234-4234-8234-123456789012";
const secondId = "12345678-1234-4234-8234-123456789013";

test("formats strict calendar dates without timezone shifts", () => {
  assert.equal(formatCalendarDate("2026-12-28"), "2026年12月28日");
  assert.equal(formatCalendarDate("2028-02-29"), "2028年2月29日");
  assert.equal(formatCalendarDate("2026-02-29"), "");
  assert.equal(formatCalendarDate("2026-02-30"), "");
  assert.equal(formatCalendarDate("2026-13-01"), "");
  assert.equal(formatCalendarDate("2026-1-01"), "");
  assert.equal(formatCalendarDate(""), "");
  assert.equal(formatCalendarDate(null), "");
});

test("formats epoch timestamps with local timezone getters and padded minutes", () => {
  const localDate = new Date(2026, 0, 2, 3, 4);
  assert.equal(formatDateTime(localDate.getTime()), "2026年1月2日 03:04");
  assert.equal(formatDateTime(new Date(2026, 0, 2, 0, 5).getTime()), "2026年1月2日 00:05");
  assert.equal(formatDateTime(new Date(2026, 0, 2, 23, 59).getTime()), "2026年1月2日 23:59");
  assert.equal(formatDateTime(Number.NaN), "");
});

test("reports the origin without leaking path or query details", () => {
  assert.equal(
    originFromAddress("https://few.jiahongw.com/login?mode=sign-in"),
    "https://few.jiahongw.com",
  );
  assert.equal(originFromAddress(null), null);
});

test("merges a cursor page only when its revision matches the visible page", () => {
  const first = [{ id, name: "衬衫" }];
  const second = [
    { id, name: "重复衬衫" },
    { id: secondId, name: "长裤" },
  ];
  assert.deepEqual(mergeCursorItems(7, 7, first, second), [
    { id, name: "衬衫" },
    { id: secondId, name: "长裤" },
  ]);
  assert.equal(mergeCursorItems(7, 8, first, second), null);

  for (const [previous, page] of [
    [[{ id: "batch-1" }], [{ id: "batch-2" }]],
    [[{ id: "clearance-1" }], [{ id: "clearance-2" }]],
    [[{ id: "picker-1" }], [{ id: "picker-2" }]],
  ]) {
    assert.deepEqual(mergeCursorItems(7, 7, previous, page), [...previous, ...page]);
  }
});

test("caches private images per owner and clears them explicitly", async () => {
  clearImageCache();
  const calls = [];
  const send = async (path, init) => {
    calls.push([path, init.headers.get("X-Few-Expected-Owner")]);
    return new Response(new Blob(["jpeg"], { type: "image/jpeg" }));
  };
  const first = createClient(send, id);
  const second = createClient(send, secondId);
  const signal = new AbortController().signal;
  assert.equal((await first.image(id, signal)).size, 4);
  assert.equal((await first.image(id, signal)).size, 4);
  assert.equal((await second.image(id, signal)).size, 4);
  assert.deepEqual(calls, [
    [`/api/assets/${id}/content`, id],
    [`/api/assets/${id}/content`, secondId],
  ]);
  clearImageCache();
  await first.image(id, signal);
  assert.equal(calls.length, 3);
});

test("accepts image MIME parameters and falls back to the response header", async () => {
  clearImageCache();
  const replies = [
    new Response(new Blob(["png"], { type: "image/png; charset=binary" })),
    new Response(new Blob(["webp"], { type: "" }), {
      headers: { "content-type": "image/webp; charset=utf-8" },
    }),
  ];
  const client = createClient(async () => replies.shift(), id);
  assert.equal((await client.image(id, new AbortController().signal)).size, 3);
  assert.equal((await client.image(secondId, new AbortController().signal)).size, 4);
  clearImageCache();
});

test("aborting an image consumer does not cancel the shared cache fill", async () => {
  clearImageCache();
  let resolveReply;
  let calls = 0;
  const client = createClient(async () => {
    calls += 1;
    return new Promise((resolve) => {
      resolveReply = resolve;
    });
  }, id);
  const controller = new AbortController();
  const pending = client.image(id, controller.signal);
  await new Promise((resolve) => setTimeout(resolve, 0));
  controller.abort();
  await assert.rejects(pending, { name: "AbortError" });
  resolveReply(new Response(new Blob(["jpeg"], { type: "image/jpeg" })));
  await new Promise((resolve) => setTimeout(resolve, 0));
  await client.image(id, new AbortController().signal);
  assert.equal(calls, 1);
  clearImageCache();
});

test("clearing the image cache aborts in-flight work and skips queued fills", async () => {
  clearImageCache();
  const ids = Array.from({ length: 5 }, () => crypto.randomUUID());
  let calls = 0;
  const client = createClient(async (_path, init) => {
    calls += 1;
    return new Promise((_resolve, reject) => {
      init.signal.addEventListener("abort", () => reject(init.signal.reason), { once: true });
    });
  }, id);
  const pending = ids.map((assetId) => client.image(assetId, new AbortController().signal));
  await new Promise((resolve) => setTimeout(resolve, 0));
  clearImageCache();
  await Promise.all(pending.map((request) => assert.rejects(request, { name: "AbortError" })));
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(calls, 4);
});

test("limits concurrent private image requests", async () => {
  clearImageCache();
  let active = 0;
  let maximum = 0;
  const client = createClient(async () => {
    active += 1;
    maximum = Math.max(maximum, active);
    await new Promise((resolve) => setTimeout(resolve, 5));
    active -= 1;
    return new Response(new Blob(["jpeg"], { type: "image/jpeg" }));
  }, id);
  await Promise.all(
    Array.from({ length: 6 }, () =>
      client.image(crypto.randomUUID(), new AbortController().signal),
    ),
  );
  assert.equal(maximum, 4);
  clearImageCache();
});

test("reads profile and updates only the validated name for the current account", async () => {
  const calls = [];
  const api = createClient(async (path, init) => {
    calls.push({ path, init });
    if (init.method === "GET") {
      return Response.json({
        user: { id, name: "我的 Few", email: "local@example.com", emailVerified: true },
        isDemo: false,
      });
    }
    return new Response(null, { status: 204 });
  }, id);
  assert.deepEqual(await api.profile(), {
    user: { name: "我的 Few", email: "local@example.com" },
    isDemo: false,
  });
  await api.updateProfile("  新名称  ");
  await assert.rejects(api.updateProfile("   "));
  assert.deepEqual(
    calls.map(({ path, init }) => [
      path,
      init.method,
      init.headers.get("X-Few-Expected-Owner"),
      init.body,
    ]),
    [
      ["/api/me", "GET", id, undefined],
      ["/api/auth/update-user", "POST", id, '{"name":"新名称"}'],
    ],
  );
});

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
        totalCount: 1,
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

test("uses the preview revision and pins the owner for lifecycle mutations", async () => {
  const requests = [];
  const api = createClient(async (path, init) => {
    requests.push([path, init.method, init.body && JSON.parse(init.body), init.headers]);
    if (path.endsWith("/impact")) {
      return Response.json({
        item: { id, name: "衬衫" },
        outfits: [],
        clearance: null,
        revision: 7,
      });
    }
    if (path.endsWith("/delete")) return Response.json({ revision: 9, batchId: secondId });
    if (path.includes("/trash/")) {
      return Response.json({
        revision: 10,
        restoredItems: [{ id, name: "衬衫" }],
        restoredOutfits: [],
        blockedOutfits: [{ id: secondId, name: "通勤", dependencies: [{ id, name: "长裤" }] }],
      });
    }
    return Response.json({ revision: 8 });
  }, "owner-one");
  const impact = await api.itemImpact(id);
  await api.clearItem(id, {
    revision: impact.revision,
    clearedOn: "2026-12-05",
    disposition: "sold",
    reason: " 试穿 ",
  });
  await api.deleteItem(id, 8, true);
  const preview = await api.restorePreview("batch", secondId);
  assert.equal(preview.blockedOutfits[0].dependencies[0].name, "长裤");
  await api.restoreTrash("batch", secondId, preview.revision);
  assert.deepEqual(
    requests.map(([path, method, body]) => [path, method, body]),
    [
      [`/api/items/${id}/impact`, "GET", undefined],
      [
        `/api/items/${id}/clearance`,
        "POST",
        { revision: 7, clearedOn: "2026-12-05", disposition: "sold", reason: "试穿" },
      ],
      [`/api/items/${id}/delete`, "POST", { revision: 8, cascade: true }],
      [`/api/trash/batch/${secondId}/preview`, "GET", undefined],
      [`/api/trash/batch/${secondId}/restore`, "POST", { revision: 10 }],
    ],
  );
  for (const request of requests) assert.equal(request[3].get("X-Few-Expected-Owner"), "owner-one");
});

test("filters only clearance statistics with validated dates for the current account", async () => {
  const calls = [];
  const api = createClient(async (path, init) => {
    calls.push([path, init.headers.get("X-Few-Expected-Owner")]);
    return Response.json({
      trash: { items: 0, outfits: 0 },
      totalClearances: 1,
      current: {
        count: 1,
        pricedCount: 1,
        totalPriceFen: 0,
        priceCoverage: 1,
        byType: [],
        bySeason: [],
        byScene: [],
      },
      clearances: { count: 0, byType: [], byDisposition: [] },
      outfits: { total: 0, valid: 0, invalid: 0, draft: 0, favorite: 0 },
    });
  }, id);
  const stats = await api.stats(undefined, { from: "2026-11-01", to: "2026-11-30" });
  assert.equal(stats.current.totalPriceFen, 0);
  assert.equal(stats.totalClearances, 1);
  assert.equal(stats.clearances.count, 0);
  assert.throws(() => api.stats(undefined, { from: "2026-12-02", to: "2026-12-01" }));
  await api.stats();
  assert.deepEqual(calls, [
    ["/api/stats?from=2026-11-01&to=2026-11-30", id],
    ["/api/stats", id],
  ]);
});

test("edits items with a pinned owner, validated type plan and opening revision", async () => {
  const calls = [];
  const api = createClient(async (path, init) => {
    calls.push([path, init.method, init.headers.get("X-Few-Expected-Owner"), init.body]);
    if (path === "/api/scenes") return Response.json({ revision: 9, scenes: [] });
    if (path.includes("/type-change?")) {
      return Response.json({ revision: 9, itemId: id, typeId: "bottom_trousers", outfits: [] });
    }
    return Response.json({ id, revision: 10 });
  }, secondId);

  assert.equal((await api.scenes()).revision, 9);
  const plan = await api.previewItemType(id, "bottom_trousers");
  assert.equal(plan.itemId, id);
  assert.equal(plan.revision, 9);
  const updated = await api.updateItem(id, 9, {
    name: "黑色长裤",
    typeId: "bottom_trousers",
    colorHex: "#252525",
    priceFen: 1999,
  });
  assert.deepEqual(updated, { id, revision: 10 });
  await assert.rejects(api.updateItem(id, 9, { name: "", typeId: "bottom_trousers" }));
  assert.deepEqual(
    calls.map(([path, method, owner]) => [path, method, owner]),
    [
      ["/api/scenes", "GET", secondId],
      [`/api/items/${id}/type-change?typeId=bottom_trousers`, "GET", secondId],
      [`/api/items/${id}`, "PATCH", secondId],
    ],
  );
  const body = JSON.parse(calls[2][3]);
  assert.equal(body.revision, 9);
  assert.equal(body.item.priceFen, 1999);
  assert.equal(body.item.colorHex, "#252525");
});

test("rejects an oversized edit before calling the transport", async () => {
  const calls = [];
  const api = createClient(async (path) => {
    calls.push(path);
    return Response.json({ id, revision: 10 });
  });
  const resolutions = Array.from({ length: 18 }, () => ({
    outfitId: crypto.randomUUID(),
    keepItemIds: Array.from({ length: 40 }, () => crypto.randomUUID()),
  }));
  await assert.rejects(
    api.updateItem(
      id,
      9,
      { name: "衬衫", typeId: "bottom_trousers", notes: "中".repeat(1800) },
      resolutions,
    ),
    { status: 413 },
  );
  assert.deepEqual(calls, []);
});

test("preserves exact prices and optional fields when editing an item", () => {
  const item = {
    imageIds: [id],
    name: "衬衫",
    typeId: "top_shirt",
    seasons: ["spring"],
    sceneIds: [],
    brand: null,
    colorName: null,
    colorHex: null,
    purchasedOn: null,
    notes: null,
  };
  const zero = itemFields({ ...item, priceFen: 0 });
  assert.equal(zero.price, "0.00");
  assert.equal(parseItemFields(zero, item.imageIds).item.priceFen, 0);
  assert.equal(parseItemFields({ ...zero, price: "" }, item.imageIds).item.priceFen, null);
  const maximum = itemFields({ ...item, priceFen: Number.MAX_SAFE_INTEGER });
  assert.equal(parseItemFields(maximum, item.imageIds).item.priceFen, Number.MAX_SAFE_INTEGER);
  assert.match(parseItemFields({ ...zero, price: "0.001" }, item.imageIds).error, /最多两位/);
  assert.equal(
    parseItemFields({ ...zero, purchasedOn: "2026-02-30" }, item.imageIds).error,
    "购入日期无效，请重新选择。",
  );
});

test("shares creation and editing validation for optional item fields", () => {
  const empty = emptyItemFields();
  assert.equal(itemFieldErrors(empty).name, "请填写衣物名称");
  assert.equal(itemFieldErrors(empty).typeId, "请选择衣物类型");

  const fields = {
    ...empty,
    name: "蓝色衬衫",
    typeId: "top_shirt",
    colorName: "蓝色",
    colorHex: "#5F8DCB",
    brand: "Few",
    purchasedOn: "2024-02-29",
    price: "129.9",
    notes: "春季通勤",
    seasons: ["spring"],
  };
  assert.deepEqual(itemFieldErrors(fields), {});
  const parsed = parseItemFields(fields, [id]);
  assert.equal(parsed.item?.brand, "Few");
  assert.equal(parsed.item?.priceFen, 12990);
  assert.equal(parsed.item?.purchasedOn, "2024-02-29");
  assert.deepEqual(
    itemFieldErrors({ ...fields, colorHex: "#123" }).colorHex,
    "颜色代码请填写六位十六进制值（#RRGGBB）。",
  );
});

test("keeps the clearance state when reading a garment detail for editing", async () => {
  const api = createClient(async (path) => {
    assert.equal(path, `/api/items/${id}`);
    return Response.json({
      item: {
        id,
        name: "已清理衬衫",
        typeId: "top_shirt",
        cleared: true,
        createdAt: 1,
        updatedAt: 2,
        revision: 3,
      },
    });
  });
  assert.equal((await api.detail(id)).cleared, true);
});

test("merges distinct edits and requires a choice only when both values changed", () => {
  const base = itemFields({
    name: "衬衫",
    typeId: "top_shirt",
    colorName: "原色名",
    colorHex: "#223344",
    brand: "原品牌",
    notes: "原记录",
    priceFen: null,
    purchasedOn: null,
    seasons: ["spring", "summer"],
    sceneIds: [],
  });
  const draft = { ...base, colorName: "本地颜色", brand: "本地品牌" };
  const latest = { ...base, brand: "远端品牌", notes: "远端记录", seasons: ["summer", "spring"] };
  const review = mergeItemFields(base, draft, latest);
  assert.deepEqual(review.changes, [
    { field: "brand", conflict: true },
    { field: "notes", conflict: false },
  ]);
  assert.equal(review.fields.colorName, "本地颜色");
  assert.equal(review.fields.brand, "本地品牌");
  assert.equal(review.fields.notes, "远端记录");
  assert.equal(mergeItemFields(base, draft, latest, { brand: "remote" }).fields.brand, "远端品牌");
});

test("retains valid choices when the type plan refreshes", () => {
  const outfit = (id, ids) => ({
    id,
    items: ids.map((id) => ({ id })),
    conflicts: [{}],
  });
  const plan = {
    itemId: "edited",
    typeId: "bottom_trousers",
    outfits: [outfit("unchanged", ["one", "two", "gone"])],
  };
  const previous = { plan, choices: { unchanged: ["one", "gone"] } };
  const refreshed = {
    ...plan,
    outfits: [outfit("unchanged", ["two", "new", "one"]), outfit("new", ["one", "two"])],
  };
  assert.deepEqual(choicesForPlan(refreshed, previous), {
    unchanged: ["new", "one"],
    new: ["one", "two"],
  });
  assert.deepEqual(choicesForPlan({ ...refreshed, typeId: "bottom_skirt" }, previous).unchanged, [
    "two",
    "new",
    "one",
  ]);
});

test("reports a rejected type-change contract as not submitted", async () => {
  let called = false;
  const api = createClient(async () => {
    called = true;
    return Response.json({ id, revision: 10 });
  });
  const resolutions = Array.from({ length: 501 }, () => ({
    outfitId: crypto.randomUUID(),
    keepItemIds: [],
  }));
  await assert.rejects(
    api.updateItem(id, 9, { name: "衬衫", typeId: "bottom_trousers" }, resolutions),
    { status: 422, message: /已保留你的输入/ },
  );
  assert.equal(called, false);
});

test("creates a scene with the current owner and the observed wardrobe version", async () => {
  const calls = [];
  const api = createClient(async (path, init) => {
    calls.push({
      path,
      method: init.method,
      owner: init.headers.get("X-Few-Expected-Owner"),
      input: JSON.parse(init.body),
    });
    return Response.json({ id, revision: 8 });
  }, secondId);
  assert.deepEqual(await api.createScene(7, "  旅行  "), { id, revision: 8 });
  await assert.rejects(api.createScene(8, "   "));
  assert.deepEqual(calls, [
    { path: "/api/scenes", method: "POST", owner: secondId, input: { revision: 7, name: "旅行" } },
  ]);
});

test("advances the item revision only for the sole confirmed scene change", () => {
  assert.equal(canAdvanceAfterSceneCreation(7, 7, 8), true);
  assert.equal(canAdvanceAfterSceneCreation(6, 7, 8), false);
  assert.equal(canAdvanceAfterSceneCreation(7, 7, 9), false);
});

test("checks the current clearance for only the requested item and owner", async () => {
  const calls = [];
  const api = createClient(async (path, init) => {
    calls.push([path, init.method, init.headers.get("X-Few-Expected-Owner")]);
    return Response.json({ entries: [], revision: 9, nextCursor: null });
  }, secondId);
  assert.deepEqual(await api.currentClearance(id), { entries: [], revision: 9, nextCursor: null });
  assert.deepEqual(calls, [[`/api/clearances?scope=current&itemId=${id}`, "GET", secondId]]);
});

test("crop positioning uses the rotated image axes", () => {
  assert.deepEqual(
    cropFrame(240, 160, {
      ...defaultCrop,
      turns: 1,
      aspect: landscapeAspect,
      zoom: 2,
      x: 100,
      y: 0,
    }),
    {
      left: 80,
      top: 0,
      width: 80,
      height: 60,
    },
  );
  assert.deepEqual(cropFrame(160, 240, { ...defaultCrop, aspect: 0.75, zoom: 2, x: 0, y: 100 }), {
    left: 0,
    top: 240 - 160 / 0.75 / 2,
    width: 80,
    height: 160 / 0.75 / 2,
  });
});

test("default crop keeps the entire upright or rotated photo", () => {
  assert.deepEqual(cropFrame(240, 160, { ...defaultCrop, turns: 1 }), {
    left: 0,
    top: 0,
    width: 160,
    height: 240,
  });
});

test("height-limited 4:3 crop retains the full pixel height", () => {
  const frame = cropFrame(650, 385, { ...defaultCrop, aspect: landscapeAspect });
  assert.equal(Math.floor(frame.width), 513);
  assert.equal(frame.height, 385);
  assert.equal(frame.top, 0);
});

test("rounds floating-point error at integral photo dimensions and floors actual fractions", () => {
  const crop = cropFrame(220, 99, { ...defaultCrop, aspect: landscapeAspect, zoom: 1.1 });
  assert.deepEqual([photoPixelLength(crop.width), photoPixelLength(crop.height)], [120, 90]);
  const fractional = cropFrame(650, 385, { ...defaultCrop, aspect: landscapeAspect, zoom: 1 });
  assert.deepEqual(
    [photoPixelLength(fractional.width), photoPixelLength(fractional.height)],
    [513, 385],
  );
  assert.equal(photoPixelLength(119.999999), 119);
  assert.equal(photoPixelLength(0.5), 1);
});

test("registers and resends verification without relying on a session response", async () => {
  const requests = [];
  const client = createClient(async (path, init) => {
    requests.push({ path, method: init.method, body: JSON.parse(init.body) });
    return new Response(null, { status: 204 });
  });
  await client.signUp("  local@example.com  ", "local-test-passphrase");
  await client.resendVerification("  local@example.com  ");
  assert.deepEqual(requests, [
    {
      path: "/api/auth/sign-up/email",
      method: "POST",
      body: {
        email: "local@example.com",
        password: "local-test-passphrase",
        name: "Few 用户",
        callbackURL: "/login?verified=1",
      },
    },
    {
      path: "/api/auth/send-verification-email",
      method: "POST",
      body: { email: "local@example.com", callbackURL: "/login?verified=1" },
    },
  ]);
});

test("recovers the registration email state from the known Better Auth failures", async () => {
  const client = createClient(async () =>
    Response.json({ message: "mail failure", code: "MAIL_DELIVERY_FAILED" }, { status: 503 }),
  );
  await assert.rejects(() => client.signUp("local@example.com", "local-test-passphrase"), {
    status: 503,
    code: "MAIL_DELIVERY_FAILED",
  });
});

test("requests a password reset for the entered email with a fixed Web callback", async () => {
  const requests = [];
  const client = createClient(async (path, init) => {
    requests.push({ path, method: init.method, body: JSON.parse(init.body) });
    return new Response(null, { status: 204 });
  });
  await client.requestPasswordReset("  local@example.com  ");
  assert.deepEqual(requests, [
    {
      path: "/api/auth/request-password-reset",
      method: "POST",
      body: { email: "local@example.com", redirectTo: "/reset-password" },
    },
  ]);
});

test("favorites and copies an outfit with the shown revision and account condition", async () => {
  const calls = [];
  const api = createClient(async (path, init) => {
    calls.push([
      path,
      init.method,
      JSON.parse(init.body),
      init.headers.get("x-few-expected-owner"),
    ]);
    return Response.json({ id: path.endsWith("/copy") ? secondId : id, revision: 8 });
  }, id);
  await api.setOutfitFavorite(id, 7, false);
  assert.equal((await api.copyOutfit(id, 7)).id, secondId);
  await assert.rejects(async () => api.copyOutfit("invalid", 7));
  await assert.rejects(async () => api.setOutfitFavorite(id, -1, true));
  assert.deepEqual(calls, [
    [`/api/outfits/${id}/favorite`, "POST", { revision: 7, favorite: false }, id],
    [`/api/outfits/${id}/copy`, "POST", { revision: 7 }, id],
  ]);
});

test("moves an outfit to trash with the preview revision and account condition", async () => {
  const calls = [];
  const api = createClient(async (path, init) => {
    calls.push([
      path,
      init.method,
      JSON.parse(init.body),
      init.headers.get("x-few-expected-owner"),
    ]);
    return Response.json({ revision: 8, batchId: secondId });
  }, id);
  assert.equal((await api.deleteOutfit(id, 7)).revision, 8);
  await assert.rejects(async () => api.deleteOutfit("invalid", 7));
  await assert.rejects(async () => api.deleteOutfit(id, -1));
  assert.deepEqual(calls, [[`/api/outfits/${id}/delete`, "POST", { revision: 7 }, id]]);
});

test("only the fixed local proxy or an explicit secure same-origin page can start NSH Web", async () => {
  const { webApiPrefix } = await import("../src/web-account.js");
  assert.equal(webApiPrefix("http://few-nsh.localhost:5192", false, false), "/__few_nsh_api");
  assert.equal(webApiPrefix("https://example.test", true, true), "");
  assert.equal(webApiPrefix("https://example.test", true, false), null);
  assert.equal(webApiPrefix("http://example.test", true, true), null);
  assert.equal(webApiPrefix("https://example.test", false, true), null);
  assert.equal(webApiPrefix(null, true, true), null);
});

test("HTTPS candidate maps known bookmarks and leaves old filters and reset links intact", async () => {
  const { candidateAddress, candidateOrigin } = await import("../scripts/https-candidate.mjs");
  const route = (path) => candidateAddress(new URL(path, candidateOrigin));
  assert.equal(route("/"), "shell");
  assert.equal(route("/login?verified=1&error=invalid"), "shell");
  assert.equal(route(`/items/${id}`), `/#item=${id}`);
  assert.equal(route(`/outfits/${id}`), `/#outfit=${id}`);
  const sections = {
    outfits: "outfit",
    account: "account",
    stats: "stats",
    trash: "trash",
    clearances: "clearances",
  };
  for (const [pathname, hash] of Object.entries(sections)) {
    assert.equal(route(`/${pathname}`), `/#${hash}`);
  }
  assert.equal(route("/?q=coat"), null);
  assert.equal(route("/reset-password?token=fixture"), null);
  assert.equal(route("/login?returnTo=%2Fstats"), null);
  assert.equal(route(`/items/${id}/edit`), null);
});

test("disposing an NSH web account observer closes its channel", async () => {
  const { observeWebAccount } = await import("../src/web-account.js");
  const originalBroadcast = globalThis.BroadcastChannel;
  const originalWindow = globalThis.window;
  const opened = [];
  const eventWindow = new EventTarget();
  let focusCount = 0;
  globalThis.window = eventWindow;
  globalThis.BroadcastChannel = class extends EventTarget {
    constructor(name) {
      super();
      this.name = name;
      this.closed = false;
      opened.push(this);
    }
    close() {
      this.closed = true;
    }
  };
  try {
    const dispose = observeWebAccount(
      () => {},
      () => focusCount++,
    );
    eventWindow.dispatchEvent(new Event("focus"));
    dispose();
    eventWindow.dispatchEvent(new Event("focus"));
    assert.deepEqual(
      opened.map(({ name }) => name),
      ["few-session"],
    );
    assert.ok(opened.every(({ closed }) => closed));
    assert.equal(focusCount, 1);
  } finally {
    globalThis.BroadcastChannel = originalBroadcast;
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
  }
});
