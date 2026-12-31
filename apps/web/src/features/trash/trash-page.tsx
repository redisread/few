import type { TrashBatches } from "@few/api/lifecycle";
import { useState } from "react";
import {
  Link,
  type LoaderFunctionArgs,
  useLoaderData,
  useRevalidator,
  useSearchParams,
} from "react-router";
import { Button } from "../../components/ui/button";
import { api } from "../../lib/http";
import { authenticated } from "../../navigation/loaders";
import { assetUrl } from "../media/upload-image";
import { RestoreDialog } from "./restore-dialog";
export const loader = ({ request }: LoaderFunctionArgs) =>
  authenticated(() =>
    api<TrashBatches>(
      `/trash/batches${new URL(request.url).search.replace(/([?&])kind=[^&]*&?/, "$1").replace(/[?&]$/, "")}`,
    ),
  );
export function Component() {
  const data = useLoaderData<typeof loader>();
  const [params, setParams] = useSearchParams();
  const revalidator = useRevalidator();
  const [target, setTarget] = useState<{ kind: "item" | "outfit" | "batch"; id: string } | null>(
    null,
  );
  return (
    <>
      <Link className="text-link" to="/account">
        返回我的
      </Link>
      <div className="page-heading mt-6">
        <div>
          <p className="eyebrow">NOT GONE, JUST ASIDE</p>
          <h1>回收站</h1>
          <p className="mt-2 text-muted-foreground">这里的内容不会自动清除，随时可以恢复。</p>
        </div>
      </div>
      <p className="result-meta">
        已删除衣物 {data.counts.items} 件 · 已删除穿搭 {data.counts.outfits} 套
      </p>
      {data.batches.length ? (
        <div className="space-y-6">
          {data.batches.map((batch) => (
            <section className="history-panel" key={batch.id} aria-label={`删除批次 ${batch.id}`}>
              <header className="panel-heading">
                <h2>{new Date(batch.createdAt).toLocaleString("zh-CN")}</h2>
                <Button onClick={() => setTarget({ kind: "batch", id: batch.id })}>
                  恢复本次删除
                </Button>
              </header>
              {batch.entries.map((entry) => (
                <article className="history-row" key={entry.deletionId}>
                  {entry.imageId ? (
                    <img
                      className="history-thumb"
                      src={assetUrl(entry.imageId)}
                      alt=""
                      decoding="async"
                    />
                  ) : (
                    <span className="history-thumb history-placeholder">
                      {entry.kind === "item" ? "衣物" : "穿搭"}
                    </span>
                  )}
                  <div className="grow min-w-0">
                    <h3 className="font-bold">{entry.name}</h3>
                    <p className="text-xs text-muted-foreground">{entry.typeName ?? "穿搭"}</p>
                    {entry.dependencies.length > 0 && (
                      <p className="text-xs text-destructive">
                        请先恢复：{entry.dependencies.map((item) => item.name).join("、")}
                      </p>
                    )}
                  </div>
                  <Button
                    variant="outline"
                    onClick={() => setTarget({ kind: entry.kind, id: entry.id })}
                  >
                    单项恢复
                  </Button>
                </article>
              ))}
            </section>
          ))}
        </div>
      ) : (
        <div className="wardrobe-empty">
          <h2>回收站为空</h2>
          <p>移入回收站的内容会出现在这里。</p>
        </div>
      )}
      <div className="flex gap-3 justify-center mt-8">
        {params.has("cursor") && (
          <Button variant="outline" onClick={() => setParams({})}>
            回到第一页
          </Button>
        )}
        {data.nextCursor && (
          <Button variant="outline" onClick={() => setParams({ cursor: data.nextCursor ?? "" })}>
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
