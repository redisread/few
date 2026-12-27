export function mergeCursorItems<T extends { id: string }>(
  previousRevision: number,
  pageRevision: number,
  previousItems: T[],
  pageItems: T[],
) {
  if (previousRevision !== pageRevision) return null;
  const seen = new Set(previousItems.map((item) => item.id));
  return [...previousItems, ...pageItems.filter((item) => !seen.has(item.id))];
}
