import { garmentTypes, seasonLabels } from "@shared/garment-types";
import type { Bootstrap, ItemDetail as Item } from "@shared/item-contracts";
import { ArrowLeft } from "lucide-react";
import { Link, type LoaderFunctionArgs, useLoaderData } from "react-router";
import { authenticated } from "@/app/loaders";
import { api } from "@/lib/http";
import { GarmentPlaceholder } from "./garment-placeholder";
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
        <div className="garment-art detail-art">
          <GarmentPlaceholder category={type?.category ?? "top"} color={item.colorHex} />
        </div>
        <div>
          <p className="eyebrow">YOUR WARDROBE</p>
          <h1 className="text-3xl font-bold mt-3 break-words">{item.name}</h1>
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
