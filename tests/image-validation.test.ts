import { expect, it } from "vitest";
import { validateImage } from "../apps/web/src/server/services/image-validation";

it("真实解码 PNG，并拒绝 SVG、截断图与超限尺寸", () => {
  const png = Uint8Array.from(
    atob(
      "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEUlEQVR4nGP4z8DA8B+MgBgAHfAD/dPQfSYAAAAASUVORK5CYII=",
    ),
    (char) => char.charCodeAt(0),
  );
  expect(validateImage(png)).toEqual({
    mimeType: "image/png",
    width: 2,
    height: 2,
    byteSize: png.length,
  });
  expect(() =>
    validateImage(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>')),
  ).toThrow();
  expect(() => validateImage(png.slice(0, 40))).toThrow();
  const huge = png.slice();
  new DataView(huge.buffer).setUint32(16, 100_000);
  expect(() => validateImage(huge)).toThrow();
});

it("JPEG 和 WebP 在 Workers 中可解码，损坏数据不会令后续正常请求失败", async () => {
  const { formats } = await import("./fixtures/formats");
  for (const [format, encoded] of Object.entries(formats)) {
    const bytes = Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0));
    expect(validateImage(bytes)).toMatchObject({
      mimeType: `image/${format}`,
      width: 2,
      height: 2,
    });
    expect(() => validateImage(bytes.slice(0, bytes.length / 2))).toThrow();
    expect(validateImage(bytes).width).toBe(2);
  }
});
