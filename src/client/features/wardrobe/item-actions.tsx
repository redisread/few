import { Copy, Pencil } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useRevalidator } from "react-router";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/http";
import { ItemLifecycle } from "./item-lifecycle";
export function ItemActions({ id, revision }: { id: string; revision: number }) {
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
      navigate(`/items/${result.id}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "复制失败，请重试。");
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="mt-6 space-y-3">
      <div className="flex gap-3">
        <Button asChild>
          <Link to={`/items/${id}/edit`}>
            <Pencil />
            编辑衣物
          </Link>
        </Button>
        <Button variant="outline" onClick={copy} disabled={pending}>
          <Copy />
          {pending ? "复制中…" : "复制衣物"}
        </Button>
      </div>
      <Link className="text-link inline-block" to={`/clearances?scope=all&itemId=${id}`}>
        查看这件衣物的清理记录
      </Link>
      <ItemLifecycle id={id} />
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
