import type { HistoryPage, TrashEntry } from "@shared/lifecycle";
import { useState } from "react";
import {
  Link,
  type LoaderFunctionArgs,
  useLoaderData,
  useRevalidator,
  useSearchParams,
} from "react-router";
import { authenticated } from "@/app/loaders";
import { Button } from "@/components/ui/button";
import { assetUrl } from "@/features/media/upload-image";
import { api } from "@/lib/http";
import { RestoreDialog } from "./restore-dialog";
export const loader = ({ request }: LoaderFunctionArgs) =>
  authenticated(() => api<HistoryPage<TrashEntry>>(`/trash${new URL(request.url).search}`));
export function Component() {
  const data = useLoaderData<typeof loader>();
  const [params, setParams] = useSearchParams();
  const revalidator = useRevalidator();
  const kind = params.get("kind") === "outfit" ? "outfit" : "item";
  const [target, setTarget] = useState<{ kind: "item" | "outfit" | "batch"; id: string } | null>(
    null,
  );
  return (
    <>
      <Link className="text-link" to="/">
        返回衣橱
      </Link>
      <div className="page-heading mt-6">
        <div>
          <p className="eyebrow">NOT GONE, JUST ASIDE</p>
          <h1>回收站</h1>
          <p className="mt-2 text-muted-foreground">这里的内容不会自动清除，随时可以恢复。</p>
        </div>
      </div>
      <nav className="category-tabs" aria-label="回收站分类">
        <Button
          variant={kind === "item" ? "default" : "ghost"}
          onClick={() => setParams({ kind: "item" })}
        >
          已删除衣物
        </Button>
        <Button
          variant={kind === "outfit" ? "default" : "ghost"}
          onClick={() => setParams({ kind: "outfit" })}
        >
          已删除穿搭
        </Button>
      </nav>
      {data.entries.length ? (
        <div className="grid gap-4 md:grid-cols-2">
          {data.entries.map((entry) => (
            <article key={entry.deletionId} className="rounded-2xl border bg-card p-5 space-y-4">
              <div className="flex gap-4 items-center">
                {entry.imageId && (
                  <img
                    className="size-20 rounded-lg object-cover"
                    src={assetUrl(entry.imageId)}
                    alt=""
                  />
                )}
                <div>
                  <h2 className="font-semibold text-lg">{entry.name}</h2>
                  <p className="text-sm text-muted-foreground">
                    删除于 {new Date(entry.createdAt).toLocaleString("zh-CN")}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-3">
                <Button variant="outline" onClick={() => setTarget({ kind, id: entry.id })}>
                  单项恢复
                </Button>
                {entry.batchKind === "item_with_outfits" && (
                  <Button onClick={() => setTarget({ kind: "batch", id: entry.batchId })}>
                    恢复本次删除
                  </Button>
                )}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="wardrobe-empty">
          <h2>{kind === "item" ? "暂无已删除衣物" : "暂无已删除穿搭"}</h2>
          <p>移入回收站的内容会出现在这里。</p>
        </div>
      )}
      <div className="flex gap-3 justify-center mt-8">
        {params.has("cursor") && (
          <Button variant="outline" onClick={() => setParams({ kind })}>
            回到第一页
          </Button>
        )}
        {data.nextCursor && (
          <Button
            variant="outline"
            onClick={() => setParams({ kind, cursor: data.nextCursor ?? "" })}
          >
            下一页
          </Button>
        )}
      </div>
      {target && (
        <RestoreDialog
          key={`${target.kind}/${target.id}`}
          target={target}
          onClose={() => {
            setTarget(null);
            void revalidator.revalidate();
          }}
        />
      )}
    </>
  );
}
