import { Copy, Pencil } from "lucide-react";
import { useState } from "react";
import { Link, useLocation, useNavigate, useRevalidator } from "react-router";
import { Button } from "../../components/ui/button";
import { api } from "../../lib/http";
import { useCollectionHref } from "../../navigation/collection-navigation";
import { ItemLifecycle } from "./item-lifecycle";
export function ItemActions({ id, revision }: { id: string; revision: number }) {
  const location = useLocation();
  const href = useCollectionHref();
  const navigate = useNavigate();
  const revalidator = useRevalidator();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function copy() {
    setPending(true);
    setError("");
    try {
      const result = await api<{ id: string }>(`/items/${id}/copy`, {
        method: "POST",
        body: JSON.stringify({ revision }),
      });
      navigate(href(`/items/${result.id}`));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "复制失败，请重试。");
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="detail-actions">
      <div className="flex gap-3">
        <Button variant="outline" onClick={copy} disabled={pending}>
          <Copy />
          {pending ? "复制中…" : "复制衣物"}
        </Button>
        <Button asChild variant="outline">
          <Link to={href(`/items/${id}/edit`)} state={location.state}>
            <Pencil />
            编辑衣物
          </Link>
        </Button>
      </div>
      <ItemLifecycle id={id} />
      <p className="w-full text-sm leading-relaxed text-muted-foreground">
        不再穿的衣物可清理，重复或误录可移入回收站
      </p>
      {error && (
        <>
          <p role="alert" className="feedback-error">
            {error}
          </p>
          <Button
            variant="outline"
            onClick={() => {
              setError("");
              void revalidator.revalidate();
            }}
          >
            刷新详情
          </Button>
        </>
      )}
    </div>
  );
}
