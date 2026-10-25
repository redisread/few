import { PhotonImage } from "@cf-wasm/photon/workerd";
import { imageSize } from "image-size";
import {
  type ImageMime,
  MAX_IMAGE_BYTES,
  MAX_IMAGE_EDGE,
  MAX_IMAGE_PIXELS,
} from "../../shared/media";
import { HttpError } from "../http";

export function validateImage(bytes: Uint8Array) {
  if (bytes.length === 0 || bytes.length > MAX_IMAGE_BYTES)
    throw new HttpError(413, "图片必须小于 8 MiB");
  let image: PhotonImage | undefined;
  try {
    const header = imageSize(bytes);
    const mimes: Record<string, ImageMime> = {
      jpg: "image/jpeg",
      png: "image/png",
      webp: "image/webp",
    };
    const mimeType = header.type ? mimes[header.type] : undefined;
    if (!mimeType) throw new Error("format");
    if (
      !header.width ||
      !header.height ||
      header.width > MAX_IMAGE_EDGE ||
      header.height > MAX_IMAGE_EDGE ||
      header.width * header.height > MAX_IMAGE_PIXELS
    )
      throw new Error("dimensions");
    // 先限制解码尺寸，再实际解码，不能仅凭扩展名或可伪造的文件头通过。
    image = PhotonImage.new_from_byteslice(bytes);
    if (image.get_width() !== header.width || image.get_height() !== header.height)
      throw new Error("dimensions mismatch");
    return { mimeType, width: header.width, height: header.height, byteSize: bytes.length };
  } catch {
    throw new HttpError(
      422,
      "图片无法读取，请选择有效的 JPEG、PNG 或 WebP（长边 ≤2560，最多400万像素）",
    );
  } finally {
    image?.free();
  }
}
