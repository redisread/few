export function imageDimensions(width: number, height: number) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1)
    throw Error("图片尺寸无效");
  const ratio = Math.min(
    1,
    2560 / Math.max(width, height),
    Math.sqrt(4_000_000 / (width * height)),
  );
  return {
    width: Math.max(1, Math.floor(width * ratio)),
    height: Math.max(1, Math.floor(height * ratio)),
  };
}
export function priceToFen(text: string): number | null {
  if (!text.trim()) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(text.trim())) throw Error("价格最多保留两位小数");
  const [whole, decimal = ""] = text.trim().split(".");
  const value = Number(whole) * 100 + Number(decimal.padEnd(2, "0"));
  if (!Number.isSafeInteger(value)) throw Error("价格超出范围");
  return value;
}
