import { garmentTypes, seasonLabels } from "@few/api/garment-types";
import type { ItemList } from "@few/api/item-contracts";
import { History, Plus, Search, Shirt } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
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
  return authenticated(() => {
    const url = new URL(request.url);
    if (!url.searchParams.has("limit")) {
      url.searchParams.set(
        "limit",
        /Mobile|Android/i.test(request.headers.get("user-agent") ?? "") ? "10" : "15",
      );
    }
    return api<ItemList>(`/items${collectionSearch(url.search, false)}`, {
      signal: request.signal,
    });
  });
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
  const [isMobile, setIsMobile] = useState(false);
  const [mobileItems, setMobileItems] = useState(data.items);
  const [mobileNextCursor, setMobileNextCursor] = useState(data.nextCursor);
  const [mobileLoading, setMobileLoading] = useState(false);
  const gridRef = useRef<HTMLDivElement>(null);
  const mobileSentinelRef = useRef<HTMLDivElement>(null);
  const submittedSearch = useRef(params.get("q") ?? "");
  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const update = () => setIsMobile(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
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
      const columns = getComputedStyle(node)
        .gridTemplateColumns.trim()
        .split(/\s+/)
        .filter(Boolean).length;
      const detected = columns || Math.max(1, Math.floor((node.clientWidth + 16) / (178 + 16)));
      setColumns(detected);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const mobile = isMobile;
  const pageSize = Math.min(60, mobile ? 10 : columns * 3);

  useEffect(() => {
    const currentLimit = Number(params.get("limit") ?? 0);
    if (
      currentLimit === pageSize ||
      (currentLimit === 0 && !params.has("page") && !params.has("cursor"))
    )
      return;
    const next = new URLSearchParams(params);
    next.set("limit", String(pageSize));
    if (mobile) next.delete("page");
    else next.set("page", params.get("page") ?? "1");
    setParams(next, { replace: true });
  }, [mobile, pageSize, params, setParams]);

  useEffect(() => {
    if (!mobile) return;
    setMobileItems(data.items);
    setMobileNextCursor(data.nextCursor);
  }, [data, mobile]);

  const loadMoreMobile = useCallback(async () => {
    if (!mobile || !mobileNextCursor || mobileLoading) return;
    setMobileLoading(true);
    try {
      const next = new URLSearchParams(params);
      next.set("cursor", mobileNextCursor);
      next.set("limit", "10");
      const result = await api<ItemList>(`/items?${next}`, {});
      setMobileItems((current) => {
        const seen = new Set(current.map((item) => item.id));
        return [...current, ...result.items.filter((item) => !seen.has(item.id))];
      });
      setMobileNextCursor(result.nextCursor);
    } finally {
      setMobileLoading(false);
    }
  }, [mobile, mobileNextCursor, mobileLoading, params]);
  useEffect(() => {
    if (!mobile || !mobileSentinelRef.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) void loadMoreMobile();
      },
      { rootMargin: "320px" },
    );
    observer.observe(mobileSentinelRef.current);
    return () => observer.disconnect();
  }, [loadMoreMobile, mobile]);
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

  const visibleItems = mobile ? mobileItems : data.items;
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
      {visibleItems.length ? (
        <div className="wardrobe-grid" ref={gridRef}>
          {visibleItems.map((item, index) => (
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
      {mobile ? <div ref={mobileSentinelRef} className="h-1" aria-hidden="true" /> : null}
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
            {mobileNextCursor && (
              <Button
                variant="outline"
                onClick={() => void loadMoreMobile()}
                disabled={mobileLoading}
              >
                {mobileLoading ? "加载中…" : "加载更多"}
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
