const optionalFields = new Set([
  "brand",
  "seasons",
  "sceneIds",
  "priceFen",
  "purchasedOn",
  "notes",
]);
export function isOptionalField(field: string) {
  return optionalFields.has(field);
}

// 保留未布局的定位请求；折叠字段出现后的 onLayout 会再次测量。
export function createFieldNavigator(
  measure: (field: string, done: (y: number) => void) => void,
  scroll: (y: number) => void,
) {
  let pending: { field: string } | null = null;
  function layout() {
    const request = pending;
    if (!request) return;
    measure(request.field, (y) => {
      if (pending !== request || !Number.isFinite(y)) return;
      pending = null;
      scroll(Math.max(0, y - 12));
    });
  }
  return {
    request(field: string) {
      pending = { field };
      layout();
    },
    layout,
  };
}
