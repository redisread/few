import assert from "node:assert/strict";
import test from "node:test";
import { imageDimensions, priceToFen } from "../apps/mobile/src/features/media/limits.ts";

test("图片限制长边与像素，不放大小图；价格不丢分", () => {
  for (const [w, h] of [
    [8000, 6000],
    [12000, 1000],
    [1000, 12000],
    [10, 20],
  ]) {
    const r = imageDimensions(w, h);
    assert.ok(r.width * r.height <= 4e6);
    assert.ok(Math.max(r.width, r.height) <= 2560);
  }
  assert.deepEqual(imageDimensions(10, 20), { width: 10, height: 20 });
  assert.equal(priceToFen("19.99"), 1999);
  assert.equal(priceToFen(""), null);
  assert.throws(() => priceToFen("1.001"));
  assert.throws(() => imageDimensions(0, 1));
});

test("上传部分成功后保留已完成的资产；重试不重复上传，超限不分配资产", async () => {
  const { uploadDraftImages } = await import("../apps/mobile/src/features/media/upload.ts");
  const images = [
    { key: "a", uri: "file:a" },
    { key: "b", uri: "file:b" },
  ];
  const calls = [];
  let fail = true;
  const id = "5d5c755f-60f8-4aa2-bd42-e2ad08d362d7";
  const api = {
    request: async (path, _schema, options) => {
      calls.push(path);
      if (path.endsWith("/content") && options.bytes[0] === 2 && fail) throw Error("offline");
      return { id };
    },
  };
  const ready = (key, uploaded) => {
    images.find((i) => i.key === key).id = uploaded;
  };
  const read = async (uri) => new Uint8Array([uri.endsWith("a") ? 1 : 2]);
  const signal = new AbortController().signal;
  await assert.rejects(uploadDraftImages(api, images, ready, signal, read), /offline/);
  assert.equal(images[0].id, id);
  assert.equal(images[1].id, undefined);
  fail = false;
  calls.length = 0;
  await uploadDraftImages(api, images, ready, signal, read);
  assert.equal(calls.length, 2);
  calls.length = 0;
  await assert.rejects(
    uploadDraftImages(
      api,
      [{ key: "c", uri: "file:c" }],
      ready,
      signal,
      async () => new Uint8Array(8 * 1024 * 1024 + 1),
    ),
    /8MB/,
  );
  assert.equal(calls.length, 0);
});
