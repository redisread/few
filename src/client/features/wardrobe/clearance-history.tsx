import { type ClearanceEntry, dispositionLabels, type HistoryPage } from "@shared/lifecycle";
import { Link, type LoaderFunctionArgs, useLoaderData, useSearchParams } from "react-router";
import { authenticated } from "@/app/loaders";
import { Button } from "@/components/ui/button";
import { assetUrl } from "@/features/media/upload-image";
import { api } from "@/lib/http";
import { ItemLifecycle } from "./item-lifecycle";
export const loader = ({ request }: LoaderFunctionArgs) =>
  authenticated(() =>
    api<HistoryPage<ClearanceEntry>>(`/clearances${new URL(request.url).search}`),
  );
export function Component() {
  const data = useLoaderData<typeof loader>();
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
      {data.entries.length ? (
        <div className="grid gap-4 md:grid-cols-2">
          {data.entries.map((entry) => (
            <article key={entry.id} className="rounded-2xl border bg-card p-5 space-y-3">
              <div className="flex items-center gap-4">
                {entry.imageId && (
                  <img
                    className="size-20 rounded-lg object-cover"
                    src={assetUrl(entry.imageId)}
                    alt=""
                  />
                )}
                <div>
                  <h2 className="text-lg font-semibold">
                    <Link className="text-link" to={`/items/${entry.itemId}`}>
                      {entry.name}
                    </Link>
                  </h2>
                  <p>
                    {entry.clearedOn} · {dispositionLabels[entry.disposition]}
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
