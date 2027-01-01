import { garmentTypes, seasonLabels } from "@few/api/garment-types";
import type { ItemList } from "@few/api/item-contracts";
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
  const [columns, setColumns] = useState(5);
  const gridRef = useRef<HTMLDivElement>(null);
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
      next.delete("page");
      if (search) next.set("q", search);
      else next.delete("q");
      submittedSearch.current = search;
      setParams(next, { replace: true });
    }, 250);
    return () => clearTimeout(timer);
  }, [search, params, setParams]);
  useEffect(() => {
    const node = gridRef.current;
    if (!node) return;
    const measure = () => {
      const width = node.clientWidth;
      const next = width < 768 ? 2 : Math.max(1, Math.floor((width + 16) / (178 + 16)));
      setColumns(next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const mobile = typeof window !== "undefined" && window.innerWidth < 768;
  const pageSize = mobile ? 10 : columns * 3;

  useEffect(() => {
    const currentLimit = Number(params.get("limit") ?? 0);
    if (currentLimit === pageSize && (mobile || params.has("page"))) return;
    const next = new URLSearchParams(params);
    next.set("limit", String(pageSize));
    if (mobile) next.delete("page");
    else next.set("page", params.get("page") ?? "1");
    setParams(next, { replace: true });
  }, [mobile, pageSize, params, setParams]);

  useEffect(() => {
    if (mobile || !params.has("page")) return;
    const totalPages = Math.max(1, Math.ceil(data.totalCount / pageSize));
    const page = Math.max(1, Number(params.get("page")) || 1);
    if (page > totalPages) {
      const next = new URLSearchParams(params);
      next.set("page", String(totalPages));
      setParams(next, { replace: true });
    }
  }, [data.totalCount, mobile, pageSize, params, setParams]);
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
      <h1 className="sr-only">我的衣橱</h1>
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
        <div className="collection-actions">
          <Button asChild variant="outline">
            <Link to="/clearances">
              <History aria-hidden="true" />
              清理历史
            </Link>
          </Button>
          <Button asChild className="few-button">
            <Link to={href("/items/new")}>
              <Plus />
              添加衣物
            </Link>
          </Button>
        </div>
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
        <div className="wardrobe-grid" ref={gridRef}>
          {data.items.map((item, index) => (
            <Link className="garment-card" key={item.id} to={href(`/items/${item.id}`)}>
              <div className="garment-art">
                {item.imageId ? (
                  <img
                    className="garment-photo"
                    src={assetUrl(item.imageId)}
                    alt={item.name}
                    decoding="async"
                    loading={index < 6 ? "eager" : "lazy"}
                    fetchPriority={index < 6 ? "high" : "auto"}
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
        {!mobile ? (
          <>
            <Button
              variant="outline"
              disabled={!Number(params.get("page")) || Number(params.get("page")) <= 1}
              onClick={() => {
                const next = new URLSearchParams(params);
                next.set("page", String(Math.max(1, Number(params.get("page") ?? "1") - 1)));
                setParams(next);
              }}
            >
              上一页
            </Button>
            <span className="self-center text-sm text-muted-foreground">
              第 {Math.max(1, Number(params.get("page") ?? "1"))} /{" "}
              {Math.max(1, Math.ceil(data.totalCount / pageSize))} 页 · 共 {data.totalCount} 件
            </span>
            <Button
              variant="outline"
              disabled={
                Number(params.get("page") ?? "1") >=
                Math.max(1, Math.ceil(data.totalCount / pageSize))
              }
              onClick={() => {
                const next = new URLSearchParams(params);
                next.set("page", String(Number(params.get("page") ?? "1") + 1));
                setParams(next);
              }}
            >
              下一页
            </Button>
          </>
        ) : (
          <>
            {params.has("cursor") && (
              <Button variant="outline" onClick={() => paginate("")}>
                回到第一页
              </Button>
            )}
            {data.nextCursor && (
              <Button variant="outline" onClick={() => paginate(data.nextCursor ?? "")}>
                加载更多
              </Button>
            )}
          </>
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
