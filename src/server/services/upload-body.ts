import { MAX_IMAGE_BYTES } from "../../shared/media";
import { HttpError } from "../http";
export async function readUploadBody(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(422, "请选择图片");
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      length += part.value.length;
      if (length > MAX_IMAGE_BYTES) {
        await reader.cancel();
        throw new HttpError(413, "图片必须小于 8 MiB");
      }
      chunks.push(part.value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return bytes;
}
