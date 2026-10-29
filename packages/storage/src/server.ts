export type StoredMetadata = { size: number; httpEtag: string };
export type StoredObject = StoredMetadata & { body: ReadableStream<Uint8Array> };
export type ObjectStorage = {
  put(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  head(key: string): Promise<StoredMetadata | null>;
  get(key: string): Promise<StoredObject | null>;
  delete(key: string): Promise<void>;
};
export function createR2Storage(bucket: R2Bucket): ObjectStorage {
  return {
    async put(key, bytes, contentType) {
      await bucket.put(key, bytes, { httpMetadata: { contentType } });
    },
    async head(key) {
      const object = await bucket.head(key);
      return object ? { size: object.size, httpEtag: object.httpEtag } : null;
    },
    async get(key) {
      const object = await bucket.get(key);
      return object ? { body: object.body, size: object.size, httpEtag: object.httpEtag } : null;
    },
    async delete(key) {
      await bucket.delete(key);
    },
  };
}
export function createMemoryStorage(options: { fail?: boolean } = {}): ObjectStorage {
  const objects = new Map<string, { bytes: Uint8Array; httpEtag: string }>();
  const check = () => {
    if (options.fail) throw new Error("Local storage failure");
  };
  return {
    async put(key, bytes) {
      check();
      const copy = new Uint8Array(bytes);
      const digest = await crypto.subtle.digest("SHA-256", copy);
      const httpEtag = `"${Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("")}"`;
      objects.set(key, { bytes: copy, httpEtag });
    },
    async head(key) {
      check();
      const o = objects.get(key);
      return o ? { size: o.bytes.length, httpEtag: o.httpEtag } : null;
    },
    async get(key) {
      check();
      const o = objects.get(key);
      return o
        ? {
            size: o.bytes.length,
            httpEtag: o.httpEtag,
            body: new Blob([new Uint8Array(o.bytes)]).stream(),
          }
        : null;
    },
    async delete(key) {
      check();
      objects.delete(key);
    },
  };
}
