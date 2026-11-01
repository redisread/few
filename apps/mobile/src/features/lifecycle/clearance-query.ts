export function clearanceQuery(all: boolean, itemId?: string) {
  const query = new URLSearchParams({ limit: "30", scope: all ? "all" : "current" });
  if (itemId) query.set("itemId", itemId);
  return `/api/clearances?${query}`;
}
