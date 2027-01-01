import type { OutfitList } from "@few/api/outfit-contracts";
import { inspectOutfit, missingPartsText } from "@few/domain/outfit-rules";
import { Plus, Star } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Link,
  type LoaderFunctionArgs,
  Outlet,
  useLoaderData,
  useSearchParams,
} from "react-router";
import { Button } from "../../components/ui/button";
import { api } from "../../lib/http";
import { collectionSearch, useCollectionHref } from "../../navigation/collection-navigation";
import { authenticated } from "../../navigation/loaders";
import { CollectionRefreshNotice, useCollectionData } from "../../navigation/use-collection-data";
import { OutfitCardActions } from "./outfit-card-actions";
import { OutfitPreview } from "./outfit-preview";
import { outfitStatusLabels } from "./outfit-status-labels";
export const loader = ({ request }: LoaderFunctionArgs) =>
  authenticated(() => {
    const url = new URL(request.url);
    if (!url.searchParams.has("limit")) {
      url.searchParams.set(
        "limit",
        /Mobile|Android/i.test(request.headers.get("user-agent") ?? "") ? "8" : "12",
      );
    }
    return api<OutfitList>(`/outfits${collectionSearch(url.search, true)}`, {
      signal: request.signal,
    });
  });
export function Component() {
  const href = useCollectionHref();
  const {
    data,
    error: refreshError,
    refresh,
  } = useCollectionData(useLoaderData<typeof loader>(), loader);
  const [params, setParams] = useSearchParams();
  const [columns, setColumns] = useState(4);
  const gridRef = useRef<HTMLDivElement>(null);
  const [isMobile, setIsMobile] = useState(false);
  const [mobileItems, setMobileItems] = useState(data.outfits);
  const [mobileNextCursor, setMobileNextCursor] = useState(data.nextCursor);
  const [mobileLoading, setMobileLoading] = useState(false);
  const mobileSentinelRef = useRef<HTMLDivElement>(null);
  const mobile = isMobile;
  const pageSize = Math.min(30, mobile ? 8 : columns * 3);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const update = () => setIsMobile(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (!mobile) return;
    setMobileItems(data.outfits);
    setMobileNextCursor(data.nextCursor);
  }, [data, mobile]);
  const loadMoreMobile = useCallback(async () => {
    if (!mobile || !mobileNextCursor || mobileLoading) return;
    setMobileLoading(true);
    try {
      const next = new URLSearchParams(params);
      next.set("cursor", mobileNextCursor);
      next.set("limit", "8");
      const result = await api<OutfitList>(`/outfits?${next}`, {});
      setMobileItems((current) => {
        const seen = new Set(current.map((item) => item.id));
        return [...current, ...result.outfits.filter((item) => !seen.has(item.id))];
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
    const node = gridRef.current;
    if (!node) return;
    const measure = () => {
      const columns = getComputedStyle(node)
        .gridTemplateColumns.trim()
        .split(/\s+/)
        .filter(Boolean).length;
      setColumns(columns || Math.max(1, Math.floor((node.clientWidth + 16) / (264 + 16))));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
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
    if (mobile || !params.has("page")) return;
    const totalPages = Math.max(1, Math.ceil(data.totalCount / pageSize));
    const page = Math.max(1, Number(params.get("page")) || 1);
    if (page > totalPages) {
      const next = new URLSearchParams(params);
      next.set("page", String(totalPages));
      setParams(next, { replace: true });
    }
  }, [data.totalCount, mobile, pageSize, params, setParams]);
  return (
    <>
      <CollectionRefreshNotice error={refreshError} refresh={refresh} />
      <h1 className="sr-only">我的穿搭</h1>
      <div className="collection-toolbar">
        <nav className="category-tabs" aria-label="穿搭筛选">
          {[
            ["all", `全部 ${data.counts.total}`],
            ["favorite", `收藏 ${data.counts.favorite}`],
            ["valid", `有效 ${data.counts.valid}`],
            ["draft", `草稿 ${data.counts.draft}`],
            ["invalid", `失效 ${data.counts.invalid}`],
          ].map(([key, label]) => (
            <Button
              key={key}
              aria-pressed={(params.get("filter") ?? "all") === key}
              variant={(params.get("filter") ?? "all") === key ? "default" : "ghost"}
              onClick={() => setParams({ filter: key ?? "all" })}
            >
              {label}
            </Button>
          ))}
        </nav>
        <Button asChild variant="outline">
          <Link to={href("/outfits/new?studio=1")}>纸娃娃组合台</Link>
        </Button>
        <Button asChild className="few-button">
          <Link to={href("/outfits/new")}>
            <Plus />
            新建穿搭
          </Link>
        </Button>
      </div>
      {(mobile ? mobileItems.length : data.outfits.length) ? (
        <div className="outfit-grid" ref={gridRef}>
          {(mobile ? mobileItems : data.outfits).map((outfit) => (
            <article className="garment-card outfit-card" key={outfit.id}>
              <Link className="block" to={href(`/outfits/${outfit.id}`)}>
                <OutfitPreview compact items={outfit.items} imageId={outfit.imageId} />
                <div className="garment-caption">
                  <h2>{outfit.name}</h2>
                  <p>
                    <span className={`outfit-status status-${outfit.status}`}>
                      {outfitStatusLabels[outfit.status]}
                    </span>
                    <span>{outfit.items.length}件单品</span>
                    {outfit.isFavorite && (
                      <Star size={15} fill="currentColor" aria-label="已收藏" />
                    )}
                  </p>
                  <p className="text-xs mt-2">
                    {outfit.status === "draft"
                      ? missingPartsText(inspectOutfit(outfit.items).missingGroups)
                      : outfit.status === "invalid"
                        ? `已清理：${outfit.items
                            .filter((item) => item.cleared)
                            .map((item) => item.name)
                            .join("、")}`
                        : "组合完整"}
                  </p>
                </div>
              </Link>
              <OutfitCardActions outfit={outfit} revision={data.revision} />
            </article>
          ))}
        </div>
      ) : (
        <div className="wardrobe-empty">
          <h2>
            {params.get("filter") && params.get("filter") !== "all"
              ? "当前筛选下没有穿搭"
              : "这里还没有穿搭"}
          </h2>
          <p>先选几件单品，不完整也可以存为草稿。</p>
          {params.get("filter") && params.get("filter") !== "all" ? (
            <Button onClick={() => setParams({})}>查看全部</Button>
          ) : (
            <Button asChild>
              <Link to={href("/outfits/new")}>创建第一套穿搭</Link>
            </Button>
          )}
        </div>
      )}
      {mobile ? <div ref={mobileSentinelRef} className="h-1" aria-hidden="true" /> : null}
      <div className="flex justify-center gap-3 mt-8">
        {!mobile ? (
          <>
            <Button
              variant="outline"
              disabled={Number(params.get("page") ?? "1") <= 1}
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
              {Math.max(1, Math.ceil(data.totalCount / pageSize))} 页 · 共 {data.totalCount} 套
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
              <Button
                variant="outline"
                onClick={() =>
                  setParams({ filter: params.get("filter") ?? "all", limit: String(pageSize) })
                }
              >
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

export function OutfitCollection() {
  return (
    <>
      <Component />
      <Outlet />
    </>
  );
}
