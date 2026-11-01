import type { ItemSummary } from "@palette/api/item-contracts";
import { assetUrl } from "../features/media/upload-image";
import type { DialogPresentation } from "./route-dialog";

function Fields({ form = false }: { form?: boolean }) {
  return (
    <div
      className={form ? "dialog-placeholder-form" : "dialog-placeholder-fields"}
      aria-hidden="true"
    >
      {["type", "season", "scene", "color", "brand", "price"].map((field) => (
        <div key={field}>
          <span className="dialog-placeholder-bar" />
          <span className="dialog-placeholder-bar" />
        </div>
      ))}
    </div>
  );
}
function OutfitSlots() {
  return (
    <div className="fit-strip" aria-hidden="true">
      {["top", "bottom", "shoes", "accessory"].map((slot) => (
        <div className="fit-slot" key={slot}>
          <div className="fit-slot-art dialog-placeholder-image" />
          <div className="dialog-placeholder-line" />
        </div>
      ))}
    </div>
  );
}
export function DialogPlaceholder({
  item,
  presentation,
}: {
  item?: ItemSummary;
  presentation: DialogPresentation;
}) {
  if (presentation === "wide-editor" || presentation === "outfit-detail") {
    return (
      <div className="dialog-placeholder-outfit" aria-hidden="true">
        <div className="dialog-placeholder-line" />
        {presentation === "wide-editor" && <div className="dialog-placeholder-input" />}
        <OutfitSlots />
        <Fields form />
      </div>
    );
  }
  if (presentation === "editor") {
    return (
      <div className="dialog-placeholder-editor">
        {item && <h3 className="sr-only">{item.name}</h3>}
        <div className="dialog-placeholder-line" aria-hidden="true" />
        <div className="dialog-placeholder-upload" aria-hidden="true" />
        <Fields form />
      </div>
    );
  }
  return (
    <div className="item-detail-layout">
      <article className="prototype-item-detail dialog-placeholder">
        <div className="item-detail-media">
          <div className="garment-art detail-art">
            {item?.imageId ? (
              <img className="garment-photo" src={assetUrl(item.imageId)} alt={item.name} />
            ) : (
              <div className="dialog-placeholder-image" aria-hidden="true" />
            )}
          </div>
        </div>
        <div className="item-detail-title">
          {item ? (
            <h3 className="text-xl font-bold break-words">{item.name}</h3>
          ) : (
            <div className="dialog-placeholder-line" aria-hidden="true" />
          )}
        </div>
        <div className="item-detail-fields">
          <Fields />
        </div>
      </article>
    </div>
  );
}
