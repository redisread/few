import { ApiError, type Client } from "./api.ts";
import { withAccountLock } from "./platform.ts";

class AccountChanged extends Error {}

export function isAccountError(cause: unknown) {
  return cause instanceof AccountChanged || (cause instanceof ApiError && cause.status === 401);
}

export function withOwner<T>(
  api: Client,
  owner: string,
  signal: AbortSignal,
  operation: () => Promise<T>,
) {
  return withAccountLock(async () => {
    signal.throwIfAborted();
    if ((await api.session(signal))?.id !== owner) throw new AccountChanged();
    signal.throwIfAborted();
    return operation();
  });
}
