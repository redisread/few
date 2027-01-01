import { categories, categoryLabels, garmentTypes } from "@few/api/garment-types";
import type { OutfitDetail } from "@few/api/outfit-contracts";
import { inspectOutfit, missingPartsText } from "@few/domain/outfit-rules";
import { Copy, Pencil, Star } from "lucide-react";
import { useState } from "react";
import {
  Link,
  type LoaderFunctionArgs,
  useLocation,
  useNavigate,
  useParams,
  useRevalidator,
} from "react-router";
import { Button } from "../../components/ui/button";
import { api } from "../../lib/http";
import { useDialogData } from "../../navigation/async-dialog";
import { useCollectionHref } from "../../navigation/collection-navigation";
import { authenticated } from "../../navigation/loaders";
import { RouteDialog } from "../../navigation/route-dialog";
import { assetUrl } from "../media/upload-image";
import { GarmentPlaceholder } from "../wardrobe/garment-placeholder";
import { DeleteOutfit } from "./delete-outfit";
import { OutfitPreview } from "./outfit-preview";
import { outfitStatusLabels } from "./outfit-status-labels";
export const loader = ({ params, request }: LoaderFunctionArgs) =>
  authenticated(() =>
    api<{ outfit: OutfitDetail }>(`/outfits/${params.id}`, { signal: request.signal }),
  );
export function Component() {
  const { itemId } = useParams();
  const location = useLocation();
  const { outfit } = useDialogData<typeof loader>();
  const href = useCollectionHref();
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
      if (kind === "copy") navigate(href(`/outfits/${result.id}`));
      else await revalidator.revalidate();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "操作失败，请重试");
    } finally {
      setPending(false);
    }
  }
  return (
    <RouteDialog
      title={outfit.name}
      closeTo={
        itemId
          ? `${location.pathname.toLowerCase().startsWith("/clearances/") ? "/clearances" : ""}/items/${itemId}`
          : "/outfits"
      }
      busy={pending}
      footer={
        <>
          <div className="flex flex-wrap gap-3">
            <Button asChild>
              <Link to={href(`/outfits/${outfit.id}/edit?studio=1`)}>纸娃娃编辑</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link to={href(`/outfits/${outfit.id}/edit`)}>
                <Pencil />
                高级表单编辑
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
        </>
      }
    >
      <div className="flex justify-between items-center mb-4">
        <span className={`outfit-status status-${outfit.status}`}>
          {outfitStatusLabels[outfit.status]}
        </span>
      </div>
      <OutfitPreview items={outfit.items} />
      {outfit.imageId && (
        <img
          className="detail-outfit-cover"
          src={assetUrl(outfit.imageId)}
          alt="穿搭效果图"
          decoding="async"
        />
      )}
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
      {outfit.status !== "draft" && (
        <p className="info-note">
          {outfit.status === "valid"
            ? "组合完整，可以直接穿出门。"
            : `包含已清理衣物：${outfit.items
                .filter((item) => item.cleared)
                .map((item) => item.name)
                .join("、")}。请替换或移除。`}
        </p>
      )}
      {categories
        .filter((category) => outfit.items.some((item) => item.category === category))
        .map((category) => (
          <section className="member-group" key={category}>
            <h3>{categoryLabels[category]}</h3>
            {outfit.items
              .filter((item) => item.category === category)
              .map((item) => (
                <Link
                  className="outfit-member"
                  to={
                    itemId
                      ? href(
                          `${location.pathname.toLowerCase().startsWith("/clearances/") ? "/clearances" : ""}/items/${item.id}`,
                        )
                      : href(`/outfits/${outfit.id}/items/${item.id}`)
                  }
                  state={
                    itemId ? { dialogReturnTo: location.pathname + location.search } : undefined
                  }
                  key={item.id}
                >
                  <span className="member-thumb">
                    {item.imageId ? (
                      <img src={assetUrl(item.imageId)} alt="" decoding="async" />
                    ) : (
                      <GarmentPlaceholder
                        category={item.category}
                        typeId={item.typeId}
                        color={item.colorHex}
                      />
                    )}
                  </span>
                  <span className="grow">
                    {item.name}
                    <small className="block text-muted-foreground">
                      {garmentTypes.find((type) => type.id === item.typeId)?.name}
                    </small>
                  </span>
                  {item.cleared && (
                    <span className="text-destructive text-sm">已清理 · 请替换或移除</span>
                  )}
                </Link>
              ))}
          </section>
        ))}
    </RouteDialog>
  );
}
