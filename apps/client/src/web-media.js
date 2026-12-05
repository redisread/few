import { MAX_IMAGE_BYTES, MAX_IMAGE_EDGE, MAX_IMAGE_PIXELS } from "@palette/api/media";

import { cropFrame, photoPixelLength } from "./photo-crop.ts";

export async function renderWebPhoto(file, settings) {
  if (file.size > 40 * 1024 * 1024) throw new Error("原图超过 40 MB");
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const { left, top, width, height } = cropFrame(bitmap.width, bitmap.height, settings);
    const scale = Math.min(
      1,
      MAX_IMAGE_EDGE / Math.max(width, height),
      Math.sqrt(MAX_IMAGE_PIXELS / (width * height)),
    );
    const canvas = document.createElement("canvas");
    canvas.width = photoPixelLength(width * scale);
    canvas.height = photoPixelLength(height * scale);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("浏览器无法处理图片");
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.scale(canvas.width / width, canvas.height / height);
    const odd = settings.turns % 2 !== 0;
    context.translate(
      (odd ? bitmap.height : bitmap.width) / 2 - left,
      (odd ? bitmap.width : bitmap.height) / 2 - top,
    );
    context.rotate((settings.turns * Math.PI) / 2);
    context.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);
    const jpeg = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
    if (jpeg?.type !== "image/jpeg" || jpeg.size > MAX_IMAGE_BYTES) {
      throw new Error("图片处理失败，请换一张较小的图片");
    }
    return jpeg;
  } finally {
    bitmap.close();
  }
}
