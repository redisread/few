import { MAX_IMAGE_BYTES } from "@palette/api/media";
import { expect, it, vi } from "vitest";
import { readUploadBody } from "../apps/web/src/server/services/upload-body";

it("没有 Content-Length 的超限流也会取消读取", async () => {
  const cancel = vi.fn();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array(MAX_IMAGE_BYTES + 1));
    },
    cancel,
  });
  await expect(
    readUploadBody(new Request("https://example.com", { method: "PUT", body: stream })),
  ).rejects.toThrow("8 MiB");
  expect(cancel).toHaveBeenCalledOnce();
});
