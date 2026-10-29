import type { OutfitDetail } from "@palette/api/outfit-contracts";
import { Copy, Heart, Pencil } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useRevalidator } from "react-router";
import { Button } from "../../components/ui/button";
import { api } from "../../lib/http";
import { useCollectionHref } from "../../navigation/collection-navigation";
import { DeleteOutfit } from "./delete-outfit";
export function OutfitCardActions({
  outfit,
  revision,
}: {
  outfit: Omit<OutfitDetail, "revision">;
  revision: number;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const revalidator = useRevalidator();
  const navigate = useNavigate();
  const href = useCollectionHref();
  async function act(kind: "copy" | "favorite") {
    setBusy(true);
    setError("");
    try {
      const result = await api<{ id: string }>(`/outfits/${outfit.id}/${kind}`, {
        method: "POST",
        body: JSON.stringify({
          revision,
          ...(kind === "favorite" ? { favorite: !outfit.isFavorite } : {}),
        }),
      });
      if (kind === "copy") navigate(href(`/outfits/${result.id}`));
      else await revalidator.revalidate();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "操作失败");
      await revalidator.revalidate();
    } finally {
      setBusy(false);
    }
  }
  return (
    <footer className="outfit-card-actions">
      <Button
        variant="ghost"
        size="icon"
        disabled={busy}
        aria-label={outfit.isFavorite ? "取消收藏" : "收藏穿搭"}
        onClick={() => act("favorite")}
      >
        <Heart fill={outfit.isFavorite ? "currentColor" : "none"} />
      </Button>
      <Button variant="ghost" size="icon" asChild>
        <Link to={href(`/outfits/${outfit.id}/edit`)} aria-label="编辑穿搭">
          <Pencil />
        </Link>
      </Button>
      <Button
        variant="ghost"
        size="icon"
        disabled={busy}
        aria-label="复制穿搭"
        onClick={() => act("copy")}
      >
        <Copy />
      </Button>
      <DeleteOutfit id={outfit.id} compact />
      {error && (
        <p role="alert" className="feedback-error w-full">
          {error}
        </p>
      )}
    </footer>
  );
}
