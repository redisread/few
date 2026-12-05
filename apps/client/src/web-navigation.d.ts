export function returnToPreviousWebPage(): void;

export function rememberWebParent(parentHash: string): void;
export function returnToWebParent(parentHash: string): boolean;
export function observeWebEscape(onEscape: () => void): () => void;
