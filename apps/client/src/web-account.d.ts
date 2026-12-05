export const localApiPrefix: string;
export const localWebOrigin: string;
export function withWebAccountLock<T>(operation: () => Promise<T>): Promise<T>;
export function announceWebAccountChange(): void;
export function observeWebAccount(onChange: () => void, onFocus: () => void): () => void;
