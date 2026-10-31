export function toggleSelection<T extends { id: string }>(rows: T[], item: T): T[] {
  if (rows.some((row) => row.id === item.id)) {
    return rows.filter((row) => row.id !== item.id);
  }
  return rows.length < 40 ? [...rows, item] : rows;
}
