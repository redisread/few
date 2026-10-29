import { MAX_IMAGE_BYTES, MAX_IMAGE_EDGE, MAX_IMAGE_PIXELS } from "@palette/api/media";
export async function processImage(file: Blob) {
  if (
    file.type &&
    !["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"].includes(file.type)
  )
    throw new Error("请选择 JPEG、PNG 或 WebP 图片。");
  if (file.size > 40 * 1024 * 1024) throw new Error("原图过大，请选择小于40 MiB的图片。");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("无法读取这张图片。HEIC 等格式请先转换为 JPEG、PNG 或 WebP。");
  }
  try {
    const ratio = Math.min(
      1,
      MAX_IMAGE_EDGE / Math.max(bitmap.width, bitmap.height),
      Math.sqrt(MAX_IMAGE_PIXELS / (bitmap.width * bitmap.height)),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.floor(bitmap.width * ratio));
    canvas.height = Math.max(1, Math.floor(bitmap.height * ratio));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("当前浏览器无法处理图片。");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    // Canvas 重编码应用方向并移除原始 EXIF（包括位置）。
    const blob = await encodeCanvas(canvas);
    return blob;
  } finally {
    bitmap.close();
  }
}

export async function encodeCanvas(canvas: HTMLCanvasElement) {
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (value) => (value ? resolve(value) : reject(new Error("图片处理失败，请重试。"))),
      "image/webp",
      0.88,
    ),
  );
  if (blob.size > MAX_IMAGE_BYTES) throw new Error("处理后的图片超过8 MiB，请选择更小的图片。");
  return blob;
}
