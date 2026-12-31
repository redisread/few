import { garmentTypes, seasonLabels } from "@few/api/garment-types";
import type { Bootstrap, ItemDetail as Item } from "@few/api/item-contracts";
import type { ItemImpact } from "@few/api/lifecycle";
import { Suspense, useEffect, useState } from "react";
import {
  Await,
  Link,
  type LoaderFunctionArgs,
  useLocation,
  useParams,
  useSearchParams,
} from "react-router";
import { api } from "../../lib/http";
import { useDialogData } from "../../navigation/async-dialog";
import { authenticated } from "../../navigation/loaders";
import { RouteDialog } from "../../navigation/route-dialog";
import { assetUrl } from "../media/upload-image";
import { outfitStatusLabels } from "../outfits/outfit-status-labels";
import { GarmentPlaceholder } from "./garment-placeholder";
import { ItemActions } from "./item-actions";
export async function itemDetailLoader({ params, request }: LoaderFunctionArgs) {
  return authenticated(async () => {
    const related = api<ItemImpact>(`/items/${params.id}/impact`, { signal: request.signal }).then(
      (value) => value.outfits,
    );
    void related.catch(() => {});
    const [{ item }, bootstrap] = await Promise.all([
      api<{ item: Item }>(`/items/${params.id}`, { signal: request.signal }),
      api<Bootstrap>("/scenes", { signal: request.signal }),
    ]);
    return { item, scenes: bootstrap.scenes, related };
  });
}
export function ItemDetailPage() {
  const { item, scenes, related } = useDialogData<typeof itemDetailLoader>();
  useEffect(() => {
    void import("./item-form").catch(() => {});
  }, []);
  const [params] = useSearchParams();
  const { outfitId } = useParams();
  const location = useLocation();
  const [selected, setSelected] = useState(0);
  const imageId = item.imageIds[selected] ?? item.imageIds[0];
  const type = garmentTypes.find((type) => type.id === item.typeId);
  const colorName = item.colorName?.trim() || item.colorHex;
  const tags = [
    { label: "类型", values: type ? [type.name] : [] },
    { label: "颜色", values: colorName ? [colorName] : [], colorHex: item.colorHex },
    { label: "季节", values: item.seasons.map((season) => seasonLabels[season]) },
    { label: "品牌", values: item.brand?.trim() ? [item.brand] : [] },
  ].filter((field) => field.values.length);
  const values = [
    ["购入日期", item.purchasedOn],
    ["购买价格", item.priceFen === null ? "未填写" : `¥${(item.priceFen / 100).toFixed(2)}`],
  ].filter(([, value]) => value?.trim());
  const sceneNames = scenes
    .filter((scene) => item.sceneIds.includes(scene.id))
    .map((scene) => scene.name);
  return (
    <RouteDialog
      title="衣物详情"
      closeTo={
        typeof location.state?.dialogReturnTo === "string" &&
        location.state.dialogReturnTo.startsWith("/")
          ? location.state.dialogReturnTo
          : outfitId
            ? `/outfits/${outfitId}`
            : location.pathname.toLowerCase().startsWith("/clearances/")
              ? "/clearances"
              : "/"
      }
      footer={<ItemActions id={item.id} revision={item.revision} />}
    >
      {params.has("created") && (
        <aside className="rounded-2xl border bg-primary/10 p-5 mb-6 space-y-2">
          <h2 className="font-semibold">衣物已加入，试着搭配一下</h2>
          <p>单品还不齐也可以先保存草稿。</p>
          <Link className="text-link" to="/outfits/new">
            创建一套穿搭
          </Link>
        </aside>
      )}
      <div className="item-detail-layout">
        <article className="prototype-item-detail">
          <div className="item-detail-media">
            <div className="garment-art detail-art">
              {imageId ? (
                <img
                  className="garment-photo"
                  src={assetUrl(imageId)}
                  alt={item.name}
                  decoding="async"
                />
              ) : (
                <GarmentPlaceholder
                  category={type?.category ?? "top"}
                  typeId={item.typeId}
                  color={item.colorHex}
                />
              )}
            </div>
          </div>
          {item.imageIds.length > 1 && (
            <div className="image-thumbnails item-detail-thumbnails">
              {item.imageIds.map((id, index) => (
                <button
                  type="button"
                  key={id}
                  aria-label={`查看图片 ${index + 1}`}
                  aria-pressed={index === selected}
                  onClick={() => setSelected(index)}
                >
                  <img src={assetUrl(id)} alt="" decoding="async" />
                </button>
              ))}
            </div>
          )}
          <h2 className="item-detail-title">{item.name}</h2>
          <dl className="item-attributes">
            {tags.map((field) => (
              <div key={field.label}>
                <dt>{field.label}</dt>
                <dd>
                  <AttributeTags values={field.values} colorHex={field.colorHex} />
                </dd>
              </div>
            ))}
            {values.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
            {sceneNames.length > 0 && (
              <div className="item-attribute-wide">
                <dt>使用场景</dt>
                <dd>
                  <AttributeTags values={sceneNames} />
                </dd>
              </div>
            )}
          </dl>
          {item.notes?.trim() && (
            <section className="item-detail-notes">
              <h3>备注</h3>
              <p className="whitespace-pre-wrap break-words text-muted-foreground mt-2">
                {item.notes}
              </p>
            </section>
          )}
        </article>
      </div>
      <Suspense fallback={<p role="status">正在加载关联穿搭…</p>}>
        <Await
          resolve={related}
          errorElement={<p role="alert">关联穿搭暂时无法读取，请重新打开详情重试。</p>}
        >
          {(related) => (
            <section className="related-outfits">
              <h3>
                关联穿搭 <span>({related.length})</span>
              </h3>
              {related.length ? (
                related.map((outfit) => (
                  <Link
                    key={outfit.id}
                    to={
                      outfitId
                        ? `/outfits/${outfit.id}${location.search}`
                        : `${location.pathname.replace(/\/$/, "")}/outfits/${outfit.id}${location.search}`
                    }
                    className="outfit-member"
                  >
                    <span>
                      {outfit.name}
                      <small className="block text-muted-foreground">{outfit.summary}</small>
                    </span>
                    <span className={`outfit-status status-${outfit.status}`}>
                      {outfitStatusLabels[outfit.status]}
                    </span>
                  </Link>
                ))
              ) : (
                <p className="text-muted-foreground text-sm mt-2">还没有穿搭使用这件衣物。</p>
              )}
            </section>
          )}
        </Await>
      </Suspense>
      <Link className="text-link text-sm" to={`/clearances?scope=all&itemId=${item.id}`}>
        查看这件衣物的清理记录
      </Link>
    </RouteDialog>
  );
}

function AttributeTags({ values, colorHex }: { values: string[]; colorHex?: string | null }) {
  return (
    <span className="item-attribute-tags">
      {values.map((value) => (
        <span className="item-attribute-tag" key={value}>
          {colorHex && (
            <span
              className="item-color-swatch"
              aria-hidden="true"
              style={{ backgroundColor: colorHex }}
            />
          )}
          <span>{value}</span>
        </span>
      ))}
    </span>
  );
}
