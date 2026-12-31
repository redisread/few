import type { Category } from "@few/api/garment-types";
import type { ItemList, ItemSummary } from "@few/api/item-contracts";
import type { OutfitItem } from "@few/api/outfit-contracts";
import { useEffect, useState } from "react";
import { api } from "../../lib/http";
import { assetUrl } from "../media/upload-image";
import { GarmentPlaceholder } from "../wardrobe/garment-placeholder";
export function InlineItemRail({
  category,
  selected,
  onToggle,
}: {
  category: Category;
  selected: OutfitItem[];
  onToggle: (item: ItemSummary) => void;
}) {
  const [items, setItems] = useState<ItemSummary[]>([]);
  const [message, setMessage] = useState("正在读取衣物…");
  useEffect(() => {
    const controller = new AbortController();
    api<ItemList>(`/items?category=${category}&limit=12`, { signal: controller.signal })
      .then((data) => {
        setItems(data.items);
        setMessage(data.items.length ? "" : "还没有这个部位的衣物");
      })
      .catch(() => {
        if (!controller.signal.aborted) setMessage("读取失败，可点击选择按钮重试。");
      });
    return () => controller.abort();
  }, [category]);
  return (
    <div className="pick-rail">
      {items.map((item) => (
        <button
          type="button"
          key={item.id}
          aria-pressed={selected.some((entry) => entry.id === item.id)}
          aria-label={`选用${item.name}`}
          onClick={() => onToggle(item)}
        >
          <span>
            {item.imageId ? (
              <img src={assetUrl(item.imageId)} alt="" decoding="async" loading="lazy" />
            ) : (
              <GarmentPlaceholder
                category={item.category}
                typeId={item.typeId}
                color={item.colorHex}
              />
            )}
          </span>
          <small>{item.name}</small>
        </button>
      ))}
      {message && <p className="text-xs text-muted-foreground">{message}</p>}
    </div>
  );
}
