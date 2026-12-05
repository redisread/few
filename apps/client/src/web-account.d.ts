export const localApiPrefix: string;
export const localWebOrigin: string;
export function withWebAccountLock<T>(operation: () => Promise<T>): Promise<T>;
export function webApiPrefix(
  address: string | null,
  secure: boolean,
  candidate: boolean,
): string | null;
export function currentWebApiPrefix(address: string | null): string | null;
export function announceWebAccountChange(sameOrigin: boolean): void;
export function observeWebAccount(
  onChange: () => void,
  onFocus: () => void,
  sameOrigin: boolean,
): () => void;
