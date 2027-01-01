const MAX_ENTRIES = 120;
const MAX_BYTES = 48 * 1024 * 1024;
const MAX_ACTIVE_REQUESTS = 4;

type ImageTransport = object;
type ImageLoader = (signal: AbortSignal) => Promise<Blob>;
type Entry = { blob: Blob; size: number };
type Store = {
  valid: boolean;
  bytes: number;
  controller: AbortController;
  entries: Map<string, Entry>;
  inFlight: Map<string, Promise<Blob>>;
};
type Job = { run: () => Promise<void> };

const stores = new WeakMap<ImageTransport, Map<string, Store>>();
const activeStores = new Set<Store>();
const queue: Job[] = [];
let activeRequests = 0;

function createStore(): Store {
  const store: Store = {
    valid: true,
    bytes: 0,
    controller: new AbortController(),
    entries: new Map(),
    inFlight: new Map(),
  };
  activeStores.add(store);
  return store;
}

function storeFor(transport: ImageTransport, owner: string) {
  let owners = stores.get(transport);
  if (!owners) {
    owners = new Map();
    stores.set(transport, owners);
  }
  let store = owners.get(owner);
  if (!store?.valid) {
    store = createStore();
    owners.set(owner, store);
  }
  return store;
}

function evict(store: Store) {
  while (store.entries.size > MAX_ENTRIES || store.bytes > MAX_BYTES) {
    const oldest = store.entries.keys().next().value;
    if (!oldest) return;
    const entry = store.entries.get(oldest);
    store.entries.delete(oldest);
    if (entry) store.bytes -= entry.size;
  }
}

function remember(store: Store, key: string, blob: Blob) {
  const previous = store.entries.get(key);
  if (previous) store.bytes -= previous.size;
  store.entries.delete(key);
  store.entries.set(key, { blob, size: blob.size });
  store.bytes += blob.size;
  evict(store);
}

function startNext() {
  while (activeRequests < MAX_ACTIVE_REQUESTS && queue.length) {
    const job = queue.shift();
    if (!job) return;
    activeRequests += 1;
    void job.run().finally(() => {
      activeRequests -= 1;
      startNext();
    });
  }
}

function enqueue(run: () => Promise<void>) {
  queue.push({ run });
  startNext();
}

function waitForAbort<T>(promise: Promise<T>, signal: AbortSignal) {
  signal.throwIfAborted();
  return new Promise<T>((resolve, reject) => {
    const abort = () => reject(signal.reason);
    signal.addEventListener("abort", abort, { once: true });
    void promise.then(
      (value) => {
        signal.removeEventListener("abort", abort);
        resolve(value);
      },
      (cause) => {
        signal.removeEventListener("abort", abort);
        reject(cause);
      },
    );
  });
}

export function loadCachedImage(
  transport: ImageTransport,
  owner: string,
  assetId: string,
  signal: AbortSignal,
  load: ImageLoader,
) {
  const store = storeFor(transport, owner);
  const cached = store.entries.get(assetId);
  if (cached) {
    store.entries.delete(assetId);
    store.entries.set(assetId, cached);
    signal.throwIfAborted();
    return Promise.resolve(cached.blob);
  }

  const existing = store.inFlight.get(assetId);
  if (existing) return waitForAbort(existing, signal);

  const request = new Promise<Blob>((resolve, reject) => {
    enqueue(async () => {
      if (!store.valid || store.controller.signal.aborted) {
        reject(store.controller.signal.reason);
        return;
      }
      try {
        const blob = await load(store.controller.signal);
        if (store.valid) remember(store, assetId, blob);
        resolve(blob);
      } catch (cause) {
        reject(cause);
      }
    });
  });
  store.inFlight.set(assetId, request);
  void request.then(
    () => {
      if (store.inFlight.get(assetId) === request) store.inFlight.delete(assetId);
    },
    () => {
      if (store.inFlight.get(assetId) === request) store.inFlight.delete(assetId);
    },
  );
  return waitForAbort(request, signal);
}

export function clearImageCache() {
  for (const store of activeStores) {
    store.valid = false;
    store.controller.abort();
    store.entries.clear();
    store.inFlight.clear();
    store.bytes = 0;
  }
  activeStores.clear();
}
