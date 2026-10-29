import { type ClearanceEntry, dispositionLabels, type HistoryPage } from "@palette/api/lifecycle";
import type { WardrobeStats } from "@palette/api/stats";
import {
  Link,
  type LoaderFunctionArgs,
  Outlet,
  useLoaderData,
  useSearchParams,
} from "react-router";
import { Button } from "../../components/ui/button";
import { api } from "../../lib/http";
import { useCollectionHref } from "../../navigation/collection-navigation";
import { authenticated } from "../../navigation/loaders";
import { CollectionRefreshNotice, useCollectionData } from "../../navigation/use-collection-data";
import { assetUrl } from "../media/upload-image";
import { GarmentPlaceholder } from "./garment-placeholder";
import { ItemLifecycle } from "./item-lifecycle";
export const loader = ({ request }: LoaderFunctionArgs) =>
  authenticated(async () => {
    const [history, stats] = await Promise.all([
      api<HistoryPage<ClearanceEntry>>(
        `/clearances${(() => {
          const params = new URL(request.url).searchParams;
          params.delete("created");
          return params.size ? `?${params}` : "";
        })()}`,
        { signal: request.signal },
      ),
      api<WardrobeStats>("/stats", { signal: request.signal }),
    ]);
    return { ...history, stats };
  });
export function Component() {
  const href = useCollectionHref();
  const {
    data,
    error: refreshError,
    refresh,
  } = useCollectionData(useLoaderData<typeof loader>(), loader);
  const [params, setParams] = useSearchParams();
  const all = params.get("scope") === "all";
  function scope(value: string) {
    const next = new URLSearchParams(params);
    next.set("scope", value);
    next.delete("cursor");
    setParams(next);
  }
  return (
    <>
      <CollectionRefreshNotice error={refreshError} refresh={refresh} />
      <Link className="text-link" to="/">
        返回衣橱
      </Link>
      <div className="page-heading mt-6">
        <div>
          <p className="eyebrow">ROOM FOR WHAT MATTERS</p>
          <h1>清理历史</h1>
          <p className="mt-2 text-muted-foreground">记下衣物的去向，也可以随时恢复到衣橱。</p>
        </div>
      </div>
      <nav className="category-tabs" aria-label="清理记录筛选">
        <Button variant={all ? "ghost" : "default"} onClick={() => scope("current")}>
          当前已清理
        </Button>
        <Button variant={all ? "default" : "ghost"} onClick={() => scope("all")}>
          全部记录
        </Button>
      </nav>
      <p className="result-meta">
        当前已清理 {data.stats.totalClearances} 件 ·{" "}
        {data.stats.clearances.byDisposition
          .map(
            (row) =>
              `${row.name === "sold" ? "出售" : row.name === "donated" ? "捐赠" : row.name === "discarded" ? "丢弃" : "其他"} ${row.count}`,
          )
          .join(" · ")}
      </p>
      {data.entries.length ? (
        <div className="history-panel">
          {data.entries.map((entry) => (
            <article key={entry.id} className="history-row">
              <div className="flex items-center gap-4 grow min-w-0">
                {entry.imageId ? (
                  <img
                    className="size-20 rounded-lg object-cover"
                    src={assetUrl(entry.imageId)}
                    alt=""
                  />
                ) : (
                  <span className="history-thumb">
                    <GarmentPlaceholder
                      category={entry.category}
                      typeId={entry.typeId}
                      color={null}
                    />
                  </span>
                )}
                <div>
                  <h2 className="text-lg font-semibold">
                    <Link className="text-link" to={href(`/items/${entry.itemId}`)}>
                      {entry.name}
                    </Link>
                  </h2>
                  <p>
                    {entry.clearedOn} ·{" "}
                    <span className={`disposition disposition-${entry.disposition}`}>
                      {dispositionLabels[entry.disposition]}
                    </span>
                  </p>
                </div>
              </div>
              {entry.reason && <p className="break-words">{entry.reason}</p>}
              {entry.restoredAt !== null ? (
                <p className="text-muted-foreground">
                  已恢复为在用
                  <span className="block text-sm">
                    {new Date(entry.restoredAt).toLocaleString("zh-CN")}
                    {entry.restoreSource === "trash_restore" ? " · 从回收站恢复" : ""}
                  </span>
                </p>
              ) : (
                <ItemLifecycle id={entry.itemId} restoreOnly />
              )}
            </article>
          ))}
        </div>
      ) : (
        <div className="wardrobe-empty">
          <h2>{all ? "暂无清理记录" : "暂无已清理衣物"}</h2>
          <p>清理后的衣物会出现在这里，记录会在恢复后保留。</p>
          <Link className="text-link" to="/">
            返回衣橱
          </Link>
        </div>
      )}
      <div className="flex justify-center gap-3 mt-8">
        {params.has("cursor") && (
          <Button
            variant="outline"
            onClick={() => {
              const next = new URLSearchParams(params);
              next.delete("cursor");
              setParams(next);
            }}
          >
            回到第一页
          </Button>
        )}
        {data.nextCursor && (
          <Button
            variant="outline"
            onClick={() => {
              const next = new URLSearchParams(params);
              next.set("cursor", data.nextCursor ?? "");
              setParams(next);
            }}
          >
            下一页
          </Button>
        )}
      </div>
    </>
  );
}

export function HistoryCollection() {
  return (
    <>
      <Component />
      <Outlet />
    </>
  );
}
