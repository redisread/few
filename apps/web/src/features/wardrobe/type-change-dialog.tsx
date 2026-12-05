import { categoryLabels, garmentTypes } from "@palette/api/garment-types";
import type { ItemInput } from "@palette/api/item-input";
import type { TypeChangePlan, TypeResolution } from "@palette/api/type-changes";
import { inspectOutfit } from "@palette/domain/outfit-rules";
import { useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../../components/ui/dialog";
import { ApiError, api } from "../../lib/http";
import { useCollectionHref } from "../../navigation/collection-navigation";
import { outfitStatusLabels } from "../outfits/outfit-status-labels";

function choices(plan: TypeChangePlan) {
  return Object.fromEntries(
    plan.outfits
      .filter((outfit) => outfit.conflicts.length)
      .map((outfit) => [outfit.id, outfit.items.map((item) => item.id)]),
  );
}
export function TypeChangeDialog({
  initial,
  draft,
  onClose,
}: {
  initial: TypeChangePlan;
  draft: ItemInput;
  onClose: () => void;
}) {
  const location = useLocation();
  const href = useCollectionHref();
  const navigate = useNavigate();
  const [plan, setPlan] = useState(initial);
  const [selected, setSelected] = useState(() => choices(initial));
  const [pending, setPending] = useState(false);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState("");
  const unresolved = plan.outfits.some(
    (outfit) =>
      outfit.conflicts.length &&
      inspectOutfit(outfit.items.filter((item) => selected[outfit.id]?.includes(item.id))).conflicts
        .length,
  );
  async function refresh() {
    setPending(true);
    setError("");
    try {
      const next = await api<TypeChangePlan>(
        `/items/${plan.itemId}/type-change?typeId=${draft.typeId}`,
      );
      setPlan(next);
      setSelected(choices(next));
      setStale(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "读取失败");
    } finally {
      setPending(false);
    }
  }
  async function save() {
    if (unresolved || stale) return;
    setPending(true);
    setError("");
    const resolutions: TypeResolution[] = Object.entries(selected).map(
      ([outfitId, keepItemIds]) => ({ outfitId, keepItemIds }),
    );
    try {
      await api(`/items/${plan.itemId}`, {
        method: "PATCH",
        body: JSON.stringify({ revision: plan.revision, item: draft, resolutions }),
      });
      navigate(href(`/items/${plan.itemId}`), { replace: true, state: location.state });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "保存失败，请重试");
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
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl"
        showCloseButton={!pending}
      >
        <DialogTitle>统一确认类型变更</DialogTitle>
        <DialogDescription>
          改为{garmentTypes.find((type) => type.id === draft.typeId)?.name}，影响{" "}
          {plan.outfits.length} 套穿搭。请选择冲突组合保留的单品，移出的衣物仍留在衣橱。
        </DialogDescription>
        <div className="space-y-4">
          {plan.outfits.map((outfit) => {
            const kept = outfit.conflicts.length
              ? outfit.items.filter((item) => selected[outfit.id]?.includes(item.id))
              : outfit.items;
            const state = inspectOutfit(kept);
            const removed = outfit.items.filter(
              (item) => !kept.some((keep) => keep.id === item.id),
            );
            return (
              <fieldset
                key={outfit.id}
                disabled={pending || stale}
                className="rounded-xl border p-4 space-y-3"
              >
                <legend className="px-2 font-semibold">{outfit.name}</legend>
                {outfit.deleted && <p className="text-sm text-muted-foreground">回收站中的穿搭</p>}
                {outfit.conflicts.length ? (
                  <>
                    <p className="text-sm">
                      {outfit.conflicts
                        .map((conflict) => `${conflict.label}最多保留${conflict.limit}件`)
                        .join("；")}
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {outfit.items.map((item) => (
                        <label key={item.id} className="flex items-start gap-2">
                          <input
                            className="mt-1"
                            type="checkbox"
                            checked={selected[outfit.id]?.includes(item.id) ?? false}
                            onChange={(event) =>
                              setSelected((current) => ({
                                ...current,
                                [outfit.id]: event.target.checked
                                  ? [...(current[outfit.id] ?? []), item.id]
                                  : (current[outfit.id] ?? []).filter((id) => id !== item.id),
                              }))
                            }
                          />
                          <span>{item.name}</span>
                          <span aria-hidden className="text-xs text-muted-foreground">
                            {categoryLabels[item.category]}
                          </span>
                        </label>
                      ))}
                    </div>
                    {removed.length > 0 && (
                      <p className="text-sm">
                        将从此穿搭移出：{removed.map((item) => item.name).join("、")}
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <p className="text-sm">无数量冲突，自动更新部位。</p>
                    <ul className="text-sm">
                      {outfit.items.map((item) => (
                        <li key={item.id}>
                          {item.name} · {categoryLabels[item.category]}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                <p className="text-sm">
                  {state.conflicts.length
                    ? "请继续调整保留单品"
                    : `修改后：${outfitStatusLabels[state.status]}`}
                  {outfit.deleted ? "（仍在回收站）" : ""}
                </p>
              </fieldset>
            );
          })}
        </div>
        {error && (
          <p role="alert" className="feedback-error">
            {error}
          </p>
        )}
        {stale && (
          <Button variant="outline" disabled={pending} onClick={() => void refresh()}>
            重新读取全部影响
          </Button>
        )}
        <div className="flex flex-wrap gap-3">
          <Button variant="outline" disabled={pending} onClick={onClose}>
            返回编辑
          </Button>
          <Button disabled={pending || stale || unresolved} onClick={() => void save()}>
            {pending ? "正在处理…" : "确认全部修改"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
