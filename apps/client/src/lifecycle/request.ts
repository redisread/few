import { effect, signal, untracked } from "nsh";
import { ApiError, type Client } from "../api.ts";
import { isAccountError } from "../owner.ts";

export type LifecycleOwner = { api: Client; onAccountChange: () => void };

export function lifecycleRequest(owner: LifecycleOwner) {
  const lifetime = new AbortController();
  const busy = signal(false);
  const error = signal("");
  effect(() => () => lifetime.abort());

  function start(load: () => void) {
    effect(() => untracked(load));
  }

  async function run<T>(
    operation: (abort: AbortSignal) => Promise<T>,
    apply: (data: T) => void,
    failure: string,
    onError?: () => void,
  ) {
    if (busy() || lifetime.signal.aborted) return;
    busy.set(true);
    error.set("");
    try {
      const value = await operation(lifetime.signal);
      lifetime.signal.throwIfAborted();
      apply(value);
    } catch (cause) {
      if (lifetime.signal.aborted) return;
      if (isAccountError(cause)) owner.onAccountChange();
      else {
        onError?.();
        error.set(cause instanceof ApiError ? cause.message : failure);
      }
    } finally {
      if (!lifetime.signal.aborted) busy.set(false);
    }
  }

  return { run, start, busy, error };
}
