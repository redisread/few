import { z } from "zod";

const errorSchema = z.object({ message: z.string() });

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
let generation = 0;
let owner = "initial";
export function setApiOwner(id: string) {
  if (owner !== "initial" && owner !== id) clearApiCache();
  owner = id;
}
type ReadEntry = {
  expires: number;
  value: Promise<unknown>;
  controller: AbortController;
  users: number;
  settled: boolean;
};
const reads = new Map<string, ReadEntry>();
function consume<T>(entry: ReadEntry, signal?: AbortSignal | null): Promise<T> {
  if (signal?.aborted) return Promise.reject(new DOMException("Aborted", "AbortError"));
  entry.users++;
  return new Promise<T>((resolve, reject) => {
    let done = false;
    const finish = () => {
      if (done) return false;
      done = true;
      signal?.removeEventListener("abort", abort);
      entry.users--;
      if (!entry.settled && entry.users === 0) entry.controller.abort();
      return true;
    };
    const abort = () => {
      if (finish()) reject(new DOMException("Aborted", "AbortError"));
    };
    signal?.addEventListener("abort", abort, { once: true });
    entry.value.then(
      (value) => {
        if (finish()) resolve(value as T);
      },
      (error) => {
        if (finish()) reject(error);
      },
    );
  });
}
export function clearApiCache() {
  generation++;
  reads.clear();
}
export function apiGeneration() {
  return generation;
}
export function api<T>(path: string, init?: RequestInit): Promise<T> {
  if (init?.signal?.aborted) return Promise.reject(new DOMException("Aborted", "AbortError"));
  const read = !init?.method || init.method === "GET";
  const mutation = !read && path !== "/bootstrap";
  const cacheable =
    read &&
    init?.cache !== "no-store" &&
    /^\/(items|outfits|scenes|stats|clearances|trash)([/?]|$)/.test(path) &&
    !path.includes("/type-change");
  const key = `${owner}:${path}`;
  const previous = cacheable ? reads.get(key) : undefined;
  if (previous && !previous.controller.signal.aborted && previous.expires > Date.now())
    return consume<T>(previous, init?.signal);
  if (mutation) clearApiCache();
  const started = generation;
  const controller = new AbortController();
  const result = request<T>(
    path,
    cacheable ? { ...init, signal: controller.signal } : init,
  ).finally(() => {
    if (mutation) clearApiCache();
  });
  if (cacheable) {
    if (reads.size >= 100) reads.delete(reads.keys().next().value ?? "");
    const entry: ReadEntry = {
      value: result,
      expires: Number.POSITIVE_INFINITY,
      controller,
      users: 0,
      settled: false,
    };
    reads.set(key, entry);
    void result.then(
      () => {
        entry.settled = true;
        entry.expires = Date.now() + 30_000;
      },
      () => {
        entry.settled = true;
      },
    );
    void result.catch(() => {
      if (started === generation && reads.get(key)?.value === result) reads.delete(key);
    });
    return consume<T>(entry, init?.signal);
  }
  return result;
}
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, {
    ...init,
    headers: { "content-type": "application/json", ...init?.headers },
  });
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) clearApiCache();
    const error = await response.json().catch(() => null);
    const parsed = errorSchema.safeParse(error);
    const message = parsed.success ? parsed.data.message : "请求失败，请重试";
    throw new ApiError(response.status, message);
  }
  return response.json();
}
