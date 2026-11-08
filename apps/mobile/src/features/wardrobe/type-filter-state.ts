export type TypeFilter = { category: string; typeId: string };
type Selection = { category: string } | { typeId: string };

export function reduceTypeFilter(current: TypeFilter, selection: Selection): TypeFilter {
  if ("category" in selection) {
    return {
      category: current.category === selection.category ? "" : selection.category,
      typeId: "",
    };
  }
  return {
    ...current,
    typeId: current.typeId === selection.typeId ? "" : selection.typeId,
  };
}
