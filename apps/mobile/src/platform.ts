import { detectImageMime } from "@few/api/background-removal";
import { expectedOwnerHeader } from "@few/api/http";
import { host, platform, UrlScheme } from "nsh";
import { originFromAddress } from "./connection-origin.ts";
import { type CropSettings, defaultCrop } from "./photo-crop.ts";
import {
  announceWebAccountChange,
  currentWebApiPrefix,
  observeWebAccount,
  withWebAccountLock,
} from "./web-account.js";
import { renderWebPhoto } from "./web-media.js";

const byteString = (bytes: Uint8Array) => {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
};
const fromBase64 = (value: string) => Uint8Array.from(atob(value), (char) => char.charCodeAt(0));

export const isWeb = platform.os === "web";
export const isIOS = platform.os === "ios";
export const isAndroid = platform.os === "android";
export const isNativeMobile = isIOS || isAndroid;

export function withAccountLock<T>(operation: () => Promise<T>) {
  return isWeb ? withWebAccountLock(operation) : operation();
}
export function announceAccountChange() {
  if (isWeb) announceWebAccountChange();
}
export function observeAccount(onChange: () => void, onFocus: () => void) {
  return isWeb ? observeWebAccount(onChange, onFocus) : () => {};
}

function webPrefix() {
  return currentWebApiPrefix(UrlScheme.url() ?? null);
}

export async function send(path: string, init: RequestInit): Promise<Response> {
  if (isWeb) {
    const prefix = webPrefix();
    if (prefix === null) throw new Error("当前网页没有配置衣橱连接");
    const headers = new Headers(init.headers);
    if (!prefix) headers.set("X-Few-Web-Client", "nsh");
    return fetch(prefix + path, { ...init, headers, credentials: "same-origin" });
  }
  init.signal?.throwIfAborted();
  const content = init.body;
  const data = content instanceof Uint8Array ? byteString(content) : content;
  const result = await host.call(
    "few.http",
    {
      path,
      method: init.method,
      contentType: new Headers(init.headers).get("Content-Type"),
      expectedOwner: new Headers(init.headers).get(expectedOwnerHeader),
      body: data,
    },
    { timeout: content instanceof Uint8Array ? 60_000 : 15_000 },
  );
  init.signal?.throwIfAborted();
  if (
    !result ||
    typeof result !== "object" ||
    !("status" in result) ||
    typeof result.status !== "number" ||
    !("type" in result) ||
    typeof result.type !== "string" ||
    !("data" in result) ||
    typeof result.data !== "string"
  ) {
    throw new Error("原生安全连接不可用");
  }
  const bytes = fromBase64(result.data);
  return new Response(bytes.length ? bytes : null, {
    status: result.status,
    headers: { "Content-Type": result.type },
  });
}

export type RenderPhotoOptions = {
  /** Automatically remove solid/light backgrounds on web/JS; native cutout hook can extend few.photo. */
  removeBackground?: boolean;
};

export function photoRenderer(file: Blob, options: RenderPhotoOptions = {}) {
  if (isWeb) return (settings: CropSettings) => renderWebPhoto(file, settings, options);
  if (file.size > 40 * 1024 * 1024) throw new Error("原图超过 40 MB");
  const data = file.arrayBuffer().then((array) => byteString(new Uint8Array(array)));
  return async (settings: CropSettings) => {
    const result = await host.call("few.photo", { data: await data, ...settings });
    if (typeof result !== "string") throw new Error("原生图片处理不可用");
    const bytes = fromBase64(result);
    return new Blob([bytes], { type: detectImageMime(bytes) });
  };
}

export function renderPhoto(
  file: Blob,
  settings: CropSettings = defaultCrop,
  options: RenderPhotoOptions = {},
) {
  return photoRenderer(file, options)(settings);
}

export function connectionAvailable() {
  if (!isWeb) return host.available();
  return webPrefix() !== null;
}

export async function connectionOrigin() {
  if (isWeb) return originFromAddress(UrlScheme.url());
  const result = await host.call("few.config", null);
  return typeof result === "string" ? result : null;
}

export async function capturePhoto(): Promise<Blob[]> {
  const result = await host.call("few.camera", null, { timeout: 0 });
  if (result === null) return [];
  if (typeof result !== "string") throw new Error("相机不可用");
  return [new Blob([fromBase64(result)], { type: "image/jpeg" })];
}
