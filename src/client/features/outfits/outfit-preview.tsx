import type { OutfitItem } from "@shared/outfit-contracts";
import { assetUrl } from "@/features/media/upload-image";
import { GarmentPlaceholder } from "@/features/wardrobe/garment-placeholder";
export function OutfitPreview({
  items,
  imageId,
}: {
  items: OutfitItem[];
  imageId?: string | null;
}) {
  return (
    <div className="outfit-preview">
      {imageId ? (
        <img className="outfit-cover" src={assetUrl(imageId)} alt="穿搭效果图" />
      ) : items.length ? (
        <div className="outfit-preview-grid">
          {items.slice(0, 6).map((item) => (
            <div key={item.id} title={item.name}>
              {item.imageId ? (
                <img src={assetUrl(item.imageId)} alt={item.name} />
              ) : (
                <GarmentPlaceholder category={item.category} color={item.colorHex} />
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-muted-foreground text-sm">还没有选择单品</p>
      )}
      {!imageId && items.length > 6 && (
        <span className="absolute bottom-2 right-2 rounded-full bg-white px-3 py-1 text-xs">
          另有 {items.length - 6} 件单品
        </span>
      )}
    </div>
  );
}
