import { garmentTypes, seasonLabels } from "@palette/api/garment-types";
import type { ItemList } from "@palette/api/item-contracts";
import { History, Plus, Search, Shirt } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  Form,
  Link,
  type LoaderFunctionArgs,
  Outlet,
  useLoaderData,
  useRouteLoaderData,
  useSearchParams,
} from "react-router";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { api } from "../../lib/http";
import { collectionSearch, useCollectionHref } from "../../navigation/collection-navigation";
import { type appLoader, authenticated } from "../../navigation/loaders";
import { CollectionRefreshNotice, useCollectionData } from "../../navigation/use-collection-data";
import { assetUrl } from "../media/upload-image";
import { GarmentPlaceholder } from "./garment-placeholder";
import { WardrobeFilters } from "./wardrobe-filters";
export async function wardrobeLoader({ request }: LoaderFunctionArgs) {
  return authenticated(() =>
    api<ItemList>(`/items${collectionSearch(new URL(request.url).search, false)}`, {
      signal: request.signal,
    }),
  );
}
export function WardrobePage() {
  const href = useCollectionHref();
  const {
    data,
    error: refreshError,
    refresh,
  } = useCollectionData(useLoaderData<typeof wardrobeLoader>(), wardrobeLoader);
  const context = useRouteLoaderData<typeof appLoader>("app");
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get("q") ?? "");
  const submittedSearch = useRef(params.get("q") ?? "");
  useEffect(() => {
    const query = params.get("q") ?? "";
    if (query !== submittedSearch.current) {
      setSearch(query);
      submittedSearch.current = query;
    }
  }, [params]);
  useEffect(() => {
    if (search === (params.get("q") ?? "")) return;
    const timer = setTimeout(() => {
      if (submittedSearch.current === search) return;
      const next = new URLSearchParams(params);
      next.delete("cursor");
      if (search) next.set("q", search);
      else next.delete("q");
      submittedSearch.current = search;
      setParams(next, { replace: true });
    }, 250);
    return () => clearTimeout(timer);
  }, [search, params, setParams]);
  function paginate(cursor: string) {
    const next = new URLSearchParams(params);
    if (cursor) next.set("cursor", cursor);
    else next.delete("cursor");
    setParams(next);
  }
  const filtered = ["q", "category", "season", "scene", "type"].some((key) => params.has(key));
  return (
    <>
      <CollectionRefreshNotice error={refreshError} refresh={refresh} />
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
            <Link to={href("/items/new")}>
              <Plus />
              添加衣物
            </Link>
          </Button>
        </div>
      </div>
      <section className="wardrobe-toolbar" aria-label="衣物筛选">
        <Form
          className="wardrobe-search"
          onSubmit={() => {
            submittedSearch.current = search;
          }}
        >
          <Search aria-hidden="true" />
          <Input
            name="q"
            aria-label="搜索衣物"
            placeholder="搜索名称、品牌或颜色"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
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
          {data.totalCount} 件衣物 · 衣橱共 {data.currentCount} 件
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
            <Link className="garment-card" key={item.id} to={href(`/items/${item.id}`)}>
              <div className="garment-art">
                {item.imageId ? (
                  <img
                    className="garment-photo"
                    src={assetUrl(item.imageId)}
                    alt={item.name}
                    loading="lazy"
                  />
                ) : (
                  <GarmentPlaceholder
                    category={item.category}
                    typeId={item.typeId}
                    color={item.colorHex}
                  />
                )}
              </div>
              <div className="garment-caption">
                <h2>{item.name}</h2>
                <p>
                  {garmentTypes.find((type) => type.id === item.typeId)?.name}
                  {item.brand ? ` · ${item.brand}` : ""}
                </p>
                <div className="mini-tags">
                  {item.seasons?.length > 0 && (
                    <span>{item.seasons.map((season) => seasonLabels[season]).join("·")}</span>
                  )}
                  {context?.scenes
                    .filter((scene) => item.sceneIds?.includes(scene.id))
                    .slice(0, 2)
                    .map((scene) => (
                      <span key={scene.id}>{scene.name}</span>
                    ))}
                </div>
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
              <Link to={href("/items/new")}>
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

export function WardrobeCollection() {
  return (
    <>
      <WardrobePage />
      <Outlet />
    </>
  );
}
