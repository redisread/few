import type { OutfitDetail } from "@shared/outfit-contracts";
import { inspectOutfit, missingPartsText, outfitStatusLabels } from "@shared/outfit-rules";
import { ArrowLeft, Copy, Pencil, Star } from "lucide-react";
import { useState } from "react";
import {
  Link,
  type LoaderFunctionArgs,
  useLoaderData,
  useNavigate,
  useRevalidator,
} from "react-router";
import { authenticated } from "@/app/loaders";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/http";
import { DeleteOutfit } from "./delete-outfit";
import { OutfitPreview } from "./outfit-preview";
export const loader = ({ params }: LoaderFunctionArgs) =>
  authenticated(() => api<{ outfit: OutfitDetail }>(`/outfits/${params.id}`));
export function Component() {
  const { outfit } = useLoaderData<typeof loader>();
  const navigate = useNavigate();
  const revalidator = useRevalidator();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  async function act(kind: "copy" | "favorite") {
    setPending(true);
    setError("");
    try {
      const result = await api<{ id: string }>(`/outfits/${outfit.id}/${kind}`, {
        method: "POST",
        body: JSON.stringify({
          revision: outfit.revision,
          ...(kind === "favorite" ? { favorite: !outfit.isFavorite } : {}),
        }),
      });
      if (kind === "copy") navigate(`/outfits/${result.id}`);
      else await revalidator.revalidate();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "操作失败，请重试");
    } finally {
      setPending(false);
    }
  }
  return (
    <>
      <Link to="/outfits" className="text-link inline-flex gap-2 mb-6">
        <ArrowLeft size={18} />
        返回穿搭
      </Link>
      <article className="item-detail">
        <OutfitPreview items={outfit.items} imageId={outfit.imageId} />
        <div>
          <p className="eyebrow">{outfitStatusLabels[outfit.status]}</p>
          <h1 className="text-3xl font-bold mt-3">{outfit.name}</h1>
          <div className="flex flex-wrap gap-3 my-6">
            <Button asChild>
              <Link to={`/outfits/${outfit.id}/edit`}>
                <Pencil />
                编辑穿搭
              </Link>
            </Button>
            <Button variant="outline" disabled={pending} onClick={() => act("favorite")}>
              <Star fill={outfit.isFavorite ? "currentColor" : "none"} />
              {outfit.isFavorite ? "取消收藏" : "收藏穿搭"}
            </Button>
            <Button variant="outline" disabled={pending} onClick={() => act("copy")}>
              <Copy />
              复制穿搭
            </Button>
          </div>
          <DeleteOutfit id={outfit.id} />
          {error && (
            <p role="alert" className="feedback-error">
              {error}
              <button
                type="button"
                className="text-link block mt-2"
                onClick={() => {
                  setError("");
                  void revalidator.revalidate();
                }}
              >
                刷新后重试
              </button>
            </p>
          )}
          {outfit.status === "draft" && (
            <p className="text-muted-foreground mb-4">
              {missingPartsText(inspectOutfit(outfit.items).missingGroups)}
            </p>
          )}
          <ul className="space-y-3">
            {outfit.items.map((item) => (
              <li key={item.id} className="outfit-member">
                <Link to={`/items/${item.id}`}>{item.name}</Link>
                {item.cleared && (
                  <span className="text-destructive text-sm">已清理 · 请替换或移除</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      </article>
    </>
  );
}
