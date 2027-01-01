import type { OutfitList } from "@few/api/outfit-contracts";
import { inspectOutfit, missingPartsText } from "@few/domain/outfit-rules";
import { Plus, Star } from "lucide-react";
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
  authenticated(() =>
    api<OutfitList>(`/outfits${collectionSearch(new URL(request.url).search, true)}`, {
      signal: request.signal,
    }),
  );
export function Component() {
  const href = useCollectionHref();
  const {
    data,
    error: refreshError,
    refresh,
  } = useCollectionData(useLoaderData<typeof loader>(), loader);
  const [params, setParams] = useSearchParams();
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
      {data.outfits.length ? (
        <div className="outfit-grid">
          {data.outfits.map((outfit) => (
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
      <div className="flex justify-center gap-3 mt-8">
        {params.has("cursor") && (
          <Button
            variant="outline"
            onClick={() => setParams({ filter: params.get("filter") ?? "all" })}
          >
            回到第一页
          </Button>
        )}
        {data.nextCursor && (
          <Button
            variant="outline"
            onClick={() =>
              setParams({ filter: params.get("filter") ?? "all", cursor: data.nextCursor ?? "" })
            }
          >
            下一页
          </Button>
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
