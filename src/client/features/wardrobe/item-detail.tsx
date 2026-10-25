import { garmentTypes, seasonLabels } from "@shared/garment-types";
import type { Bootstrap, ItemDetail as Item } from "@shared/item-contracts";
import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { Link, type LoaderFunctionArgs, useLoaderData } from "react-router";
import { authenticated } from "@/app/loaders";
import { assetUrl } from "@/features/media/upload-image";
import { api } from "@/lib/http";
import { GarmentPlaceholder } from "./garment-placeholder";
import { ItemActions } from "./item-actions";
export async function itemDetailLoader({ params }: LoaderFunctionArgs) {
  return authenticated(async () => {
    const [{ item }, bootstrap] = await Promise.all([
      api<{ item: Item }>(`/items/${params.id}`),
      api<Bootstrap>("/scenes"),
    ]);
    return { item, scenes: bootstrap.scenes };
  });
}
export function ItemDetailPage() {
  const { item, scenes } = useLoaderData<typeof itemDetailLoader>();
  const [selected, setSelected] = useState(0);
  const imageId = item.imageIds[selected] ?? item.imageIds[0];
  const type = garmentTypes.find((type) => type.id === item.typeId);
  const values = [
    ["类型", type?.name],
    ["季节", item.seasons.map((season) => seasonLabels[season]).join("、")],
    [
      "使用场景",
      scenes
        .filter((scene) => item.sceneIds.includes(scene.id))
        .map((scene) => scene.name)
        .join("、"),
    ],
    ["颜色", item.colorName],
    ["品牌", item.brand],
    ["购入日期", item.purchasedOn],
    ["购买价格", item.priceFen === null ? null : `¥${(item.priceFen / 100).toFixed(2)}`],
  ];
  return (
    <>
      <Link to="/" className="text-link inline-flex gap-2 items-center mb-6">
        <ArrowLeft size={18} />
        返回衣橱
      </Link>
      <article className="item-detail">
        <div>
          <div className="garment-art detail-art">
            {imageId ? (
              <img className="garment-photo" src={assetUrl(imageId)} alt={item.name} />
            ) : (
              <GarmentPlaceholder category={type?.category ?? "top"} color={item.colorHex} />
            )}
          </div>
          {item.imageIds.length > 1 && (
            <div className="image-thumbnails">
              {item.imageIds.map((id, index) => (
                <button
                  type="button"
                  key={id}
                  aria-label={`查看图片 ${index + 1}`}
                  aria-pressed={index === selected}
                  onClick={() => setSelected(index)}
                >
                  <img src={assetUrl(id)} alt="" />
                </button>
              ))}
            </div>
          )}
        </div>
        <div>
          <p className="eyebrow">YOUR WARDROBE</p>
          <h1 className="text-3xl font-bold mt-3 break-words">{item.name}</h1>
          <ItemActions id={item.id} revision={item.revision} />
          <dl className="item-attributes">
            {values.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value || "未填写"}</dd>
              </div>
            ))}
          </dl>
          {item.notes && (
            <div className="mt-6">
              <h2 className="font-medium">备注</h2>
              <p className="whitespace-pre-wrap break-words text-muted-foreground mt-2">
                {item.notes}
              </p>
            </div>
          )}
        </div>
      </article>
    </>
  );
}
