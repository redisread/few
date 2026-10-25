import { categoryLabels } from "@shared/garment-types";
import type { ItemList } from "@shared/item-contracts";
import { History, Plus, Search, Shirt } from "lucide-react";
import {
  Form,
  Link,
  type LoaderFunctionArgs,
  useLoaderData,
  useRouteLoaderData,
  useSearchParams,
} from "react-router";
import { type appLoader, authenticated } from "@/app/loaders";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { assetUrl } from "@/features/media/upload-image";
import { api } from "@/lib/http";
import { GarmentPlaceholder } from "./garment-placeholder";
import { WardrobeFilters } from "./wardrobe-filters";
export async function wardrobeLoader({ request }: LoaderFunctionArgs) {
  return authenticated(() => api<ItemList>(`/items${new URL(request.url).search}`));
}
export function WardrobePage() {
  const data = useLoaderData<typeof wardrobeLoader>();
  const context = useRouteLoaderData<typeof appLoader>("app");
  const [params, setParams] = useSearchParams();
  function paginate(cursor: string) {
    const next = new URLSearchParams(params);
    if (cursor) next.set("cursor", cursor);
    else next.delete("cursor");
    setParams(next);
  }
  const filtered = ["q", "category", "season", "scene", "type"].some((key) => params.has(key));
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">LESS, BUT BETTER</p>
          <h1>我的衣橱</h1>
          <p className="text-muted-foreground mt-2">看清已有的衣物，发现更多搭配可能。</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button asChild variant="outline">
            <Link to="/clearances">
              <History aria-hidden="true" />
              清理历史
            </Link>
          </Button>
          <Button asChild className="palette-button">
            <Link to="/items/new">
              <Plus />
              添加衣物
            </Link>
          </Button>
        </div>
      </div>
      <section className="wardrobe-toolbar" aria-label="衣物筛选">
        <Form className="wardrobe-search">
          <Search aria-hidden="true" />
          <Input
            key={params.get("q")}
            name="q"
            aria-label="搜索衣物"
            placeholder="搜索名称、品牌或颜色"
            defaultValue={params.get("q") ?? ""}
          />
          {[...params]
            .filter(([key]) => key !== "q" && key !== "cursor")
            .map(([key, value]) => (
              <input key={key} type="hidden" name={key} value={value} />
            ))}
          <Button type="submit" variant="secondary">
            搜索
          </Button>
        </Form>
        <WardrobeFilters params={params} scenes={context?.scenes ?? []} onApply={setParams} />
      </section>
      <div className="result-meta">
        <span>
          本页 {data.items.length} 件衣物{data.nextCursor ? " · 还有更多" : ""}
        </span>
        {filtered && (
          <Button variant="link" onClick={() => setParams({})}>
            清除筛选
          </Button>
        )}
      </div>
      {data.items.length ? (
        <div className="wardrobe-grid">
          {data.items.map((item) => (
            <Link className="garment-card" key={item.id} to={`/items/${item.id}`}>
              <div className="garment-art">
                {item.imageId ? (
                  <img
                    className="garment-photo"
                    src={assetUrl(item.imageId)}
                    alt={item.name}
                    loading="lazy"
                  />
                ) : (
                  <GarmentPlaceholder category={item.category} color={item.colorHex} />
                )}
                <span className="garment-tag">{categoryLabels[item.category]}</span>
              </div>
              <div className="garment-caption">
                <h2>{item.name}</h2>
                <p>
                  {item.brand ?? item.colorName ?? "你的日常单品"}
                  {item.priceFen !== null && <span>¥{(item.priceFen / 100).toFixed(2)}</span>}
                </p>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <section className="wardrobe-empty">
          <Shirt size={44} />
          <h2>{filtered ? "没有找到符合条件的衣物" : "衣橱从第一件开始"}</h2>
          <p>
            {filtered ? "试试其他关键词，或清除筛选。" : "把常穿的那一件放进来，慢慢整理也很好。"}
          </p>
          {filtered ? (
            <Button variant="outline" onClick={() => setParams({})}>
              清除筛选
            </Button>
          ) : (
            <Button asChild>
              <Link to="/items/new">
                <Plus />
                添加第一件衣物
              </Link>
            </Button>
          )}
        </section>
      )}
      <div className="flex justify-center gap-3 mt-8">
        {params.has("cursor") && (
          <Button variant="outline" onClick={() => paginate("")}>
            回到第一页
          </Button>
        )}
        {data.nextCursor && (
          <Button variant="outline" onClick={() => paginate(data.nextCursor ?? "")}>
            下一页
          </Button>
        )}
      </div>
    </>
  );
}
