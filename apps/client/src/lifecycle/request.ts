import { effect, signal, untracked } from "nsh";
import { ApiError, type Client } from "../api.ts";
import { isAccountError } from "../owner.ts";

export type LifecycleOwner = {
  api: Client;
  onAccountChange: () => void;
  onMutation?: (pending: boolean) => void;
};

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
    invalidateAfterFailure?: () => void,
  ) {
    if (busy() || lifetime.signal.aborted) return;
    busy.set(true);
    error.set("");
    if (invalidateAfterFailure) owner.onMutation?.(true);
    try {
      const value = await operation(lifetime.signal);
      lifetime.signal.throwIfAborted();
      apply(value);
    } catch (cause) {
      if (lifetime.signal.aborted) return;
      if (isAccountError(cause)) owner.onAccountChange();
      else {
        invalidateAfterFailure?.();
        error.set(cause instanceof ApiError ? cause.message : failure);
      }
    } finally {
      if (invalidateAfterFailure) owner.onMutation?.(false);
      if (!lifetime.signal.aborted) busy.set(false);
    }
  }

  return { run, start, busy, error };
}
