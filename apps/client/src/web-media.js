import { MAX_IMAGE_BYTES, MAX_IMAGE_EDGE, MAX_IMAGE_PIXELS } from "@palette/api/media";

export async function renderWebPhoto(file, turns, square) {
  if (file.size > 40 * 1024 * 1024) throw new Error("原图超过 40 MB");
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const shorter = Math.min(bitmap.width, bitmap.height);
    const width = square ? shorter : bitmap.width;
    const height = square ? shorter : bitmap.height;
    const scale = Math.min(
      1,
      MAX_IMAGE_EDGE / Math.max(width, height),
      Math.sqrt(MAX_IMAGE_PIXELS / (width * height)),
    );
    const drawWidth = Math.max(1, Math.floor(width * scale));
    const drawHeight = Math.max(1, Math.floor(height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = turns % 2 ? drawHeight : drawWidth;
    canvas.height = turns % 2 ? drawWidth : drawHeight;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("浏览器无法处理图片");
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.translate(canvas.width / 2, canvas.height / 2);
    context.rotate((turns * Math.PI) / 2);
    context.drawImage(
      bitmap,
      (bitmap.width - width) / 2,
      (bitmap.height - height) / 2,
      width,
      height,
      -drawWidth / 2,
      -drawHeight / 2,
      drawWidth,
      drawHeight,
    );
    const jpeg = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
    if (jpeg?.type !== "image/jpeg" || jpeg.size > MAX_IMAGE_BYTES) {
      throw new Error("图片处理失败，请换一张较小的图片");
    }
    return jpeg;
  } finally {
    bitmap.close();
  }
}
