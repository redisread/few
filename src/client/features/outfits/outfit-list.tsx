import type { OutfitList } from "@shared/outfit-contracts";
import { outfitStatusLabels } from "@shared/outfit-rules";
import { Plus, Star } from "lucide-react";
import { Link, type LoaderFunctionArgs, useLoaderData, useSearchParams } from "react-router";
import { authenticated } from "@/app/loaders";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/http";
import { OutfitPreview } from "./outfit-preview";
export const loader = ({ request }: LoaderFunctionArgs) =>
  authenticated(() => api<OutfitList>(`/outfits${new URL(request.url).search}`));
export function Component() {
  const data = useLoaderData<typeof loader>();
  const [params, setParams] = useSearchParams();
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">MAKE IT YOURS</p>
          <h1>我的穿搭</h1>
          <p className="mt-2 text-muted-foreground">把喜欢的组合留下，下一次不用从头搭配。</p>
        </div>
        <Button asChild className="palette-button">
          <Link to="/outfits/new">
            <Plus />
            新建穿搭
          </Link>
        </Button>
      </div>
      <nav className="category-tabs" aria-label="穿搭筛选">
        {[
          ["all", "全部"],
          ["favorite", "收藏"],
          ["valid", "有效"],
          ["draft", "草稿"],
          ["invalid", "失效"],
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
      {data.outfits.length ? (
        <div className="outfit-grid">
          {data.outfits.map((outfit) => (
            <Link className="garment-card outfit-card" key={outfit.id} to={`/outfits/${outfit.id}`}>
              <OutfitPreview compact items={outfit.items} imageId={outfit.imageId} />
              <div className="garment-caption">
                <h2>{outfit.name}</h2>
                <p>
                  <span className={`outfit-status status-${outfit.status}`}>
                    {outfitStatusLabels[outfit.status]}
                  </span>
                  <span>{outfit.items.length}件单品</span>
                  {outfit.isFavorite && <Star size={15} fill="currentColor" aria-label="已收藏" />}
                </p>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="wardrobe-empty">
          <h2>这里还没有穿搭</h2>
          <p>先选几件单品，不完整也可以存为草稿。</p>
          <Button asChild>
            <Link to="/outfits/new">创建第一套穿搭</Link>
          </Button>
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
