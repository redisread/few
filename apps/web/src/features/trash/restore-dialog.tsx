import type { RestoreResult } from "@palette/api/lifecycle";
import { useEffect, useState } from "react";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../../components/ui/dialog";
import { ApiError, api } from "../../lib/http";
export function RestoreDialog({
  target,
  onClose,
}: {
  target: { kind: "item" | "outfit" | "batch"; id: string };
  onClose: () => void;
}) {
  const [plan, setPlan] = useState<RestoreResult | null>(null);
  const [pending, setPending] = useState(true);
  const [error, setError] = useState("");
  const [stale, setStale] = useState(false);
  const [done, setDone] = useState(false);
  const path = `/trash/${target.kind}/${target.id}`;
  useEffect(() => {
    let active = true;
    api<RestoreResult>(`${path}/preview`)
      .then((value) => {
        if (active) setPlan(value);
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : "读取失败");
      })
      .finally(() => {
        if (active) setPending(false);
      });
    return () => {
      active = false;
    };
  }, [path]);
  async function refresh() {
    setPending(true);
    setError("");
    try {
      setPlan(await api<RestoreResult>(`${path}/preview`));
      setStale(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "读取失败");
    } finally {
      setPending(false);
    }
  }
  async function restore() {
    if (!plan) return;
    setPending(true);
    setError("");
    try {
      setPlan(
        await api<RestoreResult>(`${path}/restore`, {
          method: "POST",
          body: JSON.stringify({ revision: plan.revision }),
        }),
      );
      setDone(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "恢复失败");
      if (cause instanceof ApiError && cause.status === 409) setStale(true);
    } finally {
      setPending(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto" showCloseButton={!pending}>
        <DialogTitle>{done ? "恢复结果" : "确认恢复内容"}</DialogTitle>
        <DialogDescription>
          衣物统一恢复为在用；穿搭会重新判断状态。仍依赖其他已删除衣物的穿搭会保留在回收站。
        </DialogDescription>
        {pending && !plan && <p role="status">正在读取恢复计划…</p>}
        {plan && (
          <>
            <p className="font-semibold">
              {done ? (plan.blockedOutfits.length ? "部分恢复完成" : "恢复完成") : "本次可恢复"}
            </p>
            <p>
              {plan.restoredItems.length} 件衣物 · {plan.restoredOutfits.length} 套穿搭
            </p>
            <ul className="max-h-48 overflow-y-auto list-disc pl-5">
              {plan.restoredItems.map((item) => (
                <li key={item.id}>{item.name}</li>
              ))}
              {plan.restoredOutfits.map((outfit) => (
                <li key={outfit.id}>{outfit.name}</li>
              ))}
            </ul>
            {plan.blockedOutfits.length > 0 && (
              <div className="rounded-xl border p-4 space-y-3">
                <h3 className="font-semibold">暂不能恢复的穿搭</h3>
                {plan.blockedOutfits.map((outfit) => (
                  <div key={outfit.id}>
                    <p>{outfit.name}</p>
                    <p className="text-sm text-muted-foreground">
                      请先恢复：{outfit.dependencies.map((item) => item.name).join("、")}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
        {error && (
          <p role="alert" className="feedback-error">
            {error}
          </p>
        )}
        {(stale || (!plan && !pending)) && (
          <Button variant="outline" onClick={() => void refresh()} disabled={pending}>
            重新读取恢复计划
          </Button>
        )}
        <div className="flex gap-3">
          <Button variant="outline" disabled={pending} onClick={onClose}>
            {done ? "完成" : "取消"}
          </Button>
          {!done && plan && (
            <Button
              disabled={
                pending || stale || (!plan.restoredItems.length && !plan.restoredOutfits.length)
              }
              onClick={() => void restore()}
            >
              确认恢复
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
