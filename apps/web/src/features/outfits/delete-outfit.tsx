import type { OutfitDetail } from "@palette/api/outfit-contracts";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../../components/ui/dialog";
import { ApiError, api } from "../../lib/http";
import { useCollectionHref } from "../../navigation/collection-navigation";
export function DeleteOutfit({ id, compact = false }: { id: string; compact?: boolean }) {
  const href = useCollectionHref();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [outfit, setOutfit] = useState<OutfitDetail | null>(null);
  const [pending, setPending] = useState(false);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState("");
  async function preview() {
    setOpen(true);
    setPending(true);
    setError("");
    setOutfit(null);
    try {
      setOutfit((await api<{ outfit: OutfitDetail }>(`/outfits/${id}`)).outfit);
      setStale(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "读取失败");
    } finally {
      setPending(false);
    }
  }
  async function remove() {
    if (!outfit || stale) return;
    setPending(true);
    setError("");
    try {
      await api(`/outfits/${id}/delete`, {
        method: "POST",
        body: JSON.stringify({ revision: outfit.revision }),
      });
      setOpen(false);
      navigate(href("/outfits"));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "删除失败");
      if (cause instanceof ApiError && cause.status === 409) setStale(true);
    } finally {
      setPending(false);
    }
  }
  return (
    <>
      <Button
        variant={compact ? "ghost" : "outline"}
        size={compact ? "icon" : "default"}
        aria-label="删除穿搭"
        onClick={() => void preview()}
      >
        {compact ? <Trash2 /> : "删除穿搭"}
      </Button>
      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (!pending) setOpen(value);
        }}
      >
        <DialogContent showCloseButton={!pending}>
          <DialogTitle>删除这套穿搭？</DialogTitle>
          <DialogDescription>
            仅将这套穿搭移入回收站，其中的衣物不受影响。以后可以从回收站恢复。
          </DialogDescription>
          {outfit ? (
            <p className="font-semibold">{outfit.name}</p>
          ) : (
            pending && <p role="status">正在读取穿搭…</p>
          )}
          {error && (
            <p role="alert" className="feedback-error">
              {error}
            </p>
          )}
          {(stale || (!outfit && !pending)) && (
            <Button variant="outline" disabled={pending} onClick={() => void preview()}>
              刷新并重新确认
            </Button>
          )}
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" disabled={pending} onClick={() => setOpen(false)}>
              取消
            </Button>
            <Button
              variant="destructive"
              disabled={!outfit || pending || stale}
              onClick={() => void remove()}
            >
              确认移入回收站
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
