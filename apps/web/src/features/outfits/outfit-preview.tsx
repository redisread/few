import type { OutfitItem } from "@few/api/outfit-contracts";
import { assetUrl } from "../media/upload-image";
import { GarmentPlaceholder } from "../wardrobe/garment-placeholder";
export function OutfitPreview({
  items,
  compact = false,
}: {
  items: OutfitItem[];
  compact?: boolean;
  imageId?: string | null;
}) {
  const slots = [
    {
      label: "上装 / 连体",
      items: items.filter((item) => item.category === "top" || item.category === "onepiece"),
    },
    { label: "下装", items: items.filter((item) => item.category === "bottom") },
    { label: "鞋履", items: items.filter((item) => item.category === "shoes") },
    {
      label: "配饰",
      items: items.filter((item) => item.category === "accessory" || item.category === "underwear"),
    },
  ];
  return (
    <div className={`fit-strip${compact ? " fit-strip-compact" : ""}`}>
      {slots.map((slot) => (
        <div className="fit-slot" key={slot.label}>
          <div
            className={
              slot.items.some((item) => item.cleared) ? "fit-slot-art is-cleared" : "fit-slot-art"
            }
          >
            {slot.items[0] ? (
              <>
                {slot.items[0].imageId ? (
                  <img
                    src={assetUrl(slot.items[0].imageId)}
                    alt={slot.items[0].name}
                    decoding="async"
                    loading="lazy"
                  />
                ) : (
                  <GarmentPlaceholder
                    category={slot.items[0].category}
                    typeId={slot.items[0].typeId}
                    color={slot.items[0].colorHex}
                  />
                )}
                {slot.items.length > 1 && (
                  <span className="slot-count">+{slot.items.length - 1}</span>
                )}
                {slot.items.some((item) => item.cleared) && (
                  <span className="slot-cleared">已清理</span>
                )}
              </>
            ) : (
              <span className="text-muted-foreground text-xs">
                {slot.label === "下装" && items.some((item) => item.category === "onepiece")
                  ? "连体已含"
                  : "未选择"}
              </span>
            )}
          </div>
          <small>{slot.label}</small>
        </div>
      ))}
    </div>
  );
}
