export function clearanceConfirmation(outfits: ReadonlyArray<{ name: string }>) {
  const description = "移出当前衣橱，保留清理记录，可随时恢复。";
  if (outfits.length === 0) return description;
  return `${description}\n以下 ${outfits.length} 套关联穿搭将失效，组合仍保留。\n${outfits.map((outfit) => outfit.name).join("、")}`;
}

export function restoreConfirmation(outfits: ReadonlyArray<{ name: string }>) {
  const description = "衣物恢复为在用，清理记录仍保留。";
  if (outfits.length === 0) return description;
  return `${description}\n以下 ${outfits.length} 套关联穿搭将重新判断状态。\n${outfits.map((outfit) => outfit.name).join("、")}`;
}
