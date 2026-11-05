import { dispositionLabels, dispositions, type ItemImpact } from "@palette/api/lifecycle";
import { useState } from "react";
import { useLocation, useNavigate, useRevalidator } from "react-router";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../../components/ui/dialog";
import { Input } from "../../components/ui/input";
import { Textarea } from "../../components/ui/textarea";
import { ApiError, api } from "../../lib/http";
import { useCollectionHref } from "../../navigation/collection-navigation";

function today() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function ItemLifecycle({ id, restoreOnly = false }: { id: string; restoreOnly?: boolean }) {
  const href = useCollectionHref();
  const location = useLocation();
  const navigate = useNavigate();
  const revalidator = useRevalidator();
  const [mode, setMode] = useState<"clear" | "delete" | null>(null);
  const [impact, setImpact] = useState<ItemImpact | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [stale, setStale] = useState(false);
  const [date, setDate] = useState(today);
  const [disposition, setDisposition] = useState<(typeof dispositions)[number]>("other");
  const [reason, setReason] = useState("");
  async function preview(next: "clear" | "delete") {
    setMode(next);
    setPending(true);
    setError("");
    setImpact(null);
    try {
      setImpact(await api<ItemImpact>(`/items/${id}/impact`));
      setStale(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "无法读取影响清单");
    } finally {
      setPending(false);
    }
  }
  async function submit(cascade = false) {
    if (!impact || stale) return;
    setPending(true);
    setError("");
    const action =
      mode === "delete" ? "delete" : impact.clearance ? "clearance/restore" : "clearance";
    const body =
      mode === "delete"
        ? { revision: impact.revision, cascade }
        : impact.clearance
          ? { revision: impact.revision }
          : { revision: impact.revision, clearedOn: date, disposition, reason };
    try {
      await api(`/items/${id}/${action}`, { method: "POST", body: JSON.stringify(body) });
      setMode(null);
      if (mode === "delete")
        navigate(
          href(
            location.pathname.toLowerCase().startsWith("/outfits/")
              ? "/outfits"
              : location.pathname.toLowerCase().startsWith("/clearances/")
                ? "/clearances"
                : "/",
          ),
        );
      else await revalidator.revalidate();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "操作失败，请重试");
      if (cause instanceof ApiError && cause.status === 409) setStale(true);
    } finally {
      setPending(false);
    }
  }
  return (
    <>
      <div className="flex flex-wrap gap-3">
        {!restoreOnly && (
          <Button variant="outline" onClick={() => void preview("delete")}>
            移入回收站
          </Button>
        )}
        <Button variant="default" onClick={() => void preview("clear")}>
          {restoreOnly ? "恢复到衣橱" : "清理衣物"}
        </Button>
      </div>
      <Dialog
        open={mode !== null}
        onOpenChange={(open) => {
          if (!open && !pending) setMode(null);
        }}
      >
        <DialogContent className="prototype-dialog" showCloseButton={!pending}>
          <header className="prototype-dialog-head">
            <DialogTitle>
              {mode === "delete"
                ? "移入回收站"
                : impact?.clearance
                  ? "恢复这件衣物"
                  : "清理这件衣物"}
            </DialogTitle>
          </header>
          <div className="prototype-dialog-body space-y-4">
            <DialogDescription>
              {mode === "delete"
                ? "移入回收站，可随时恢复。"
                : impact?.clearance || restoreOnly
                  ? "衣物恢复为在用，清理记录仍保留。"
                  : "移出当前衣橱，保留清理记录，可随时恢复。"}
            </DialogDescription>
            {pending && !impact && <p role="status">正在读取影响清单…</p>}
            {impact && (
              <>
                <p className="font-semibold">{impact.item.name}</p>
                {impact.outfits.length > 0 && (
                  <div className="space-y-2">
                    <p>
                      {mode === "delete"
                        ? `将同时移入回收站的关联穿搭（${impact.outfits.length} 套）`
                        : impact.clearance
                          ? `以下 ${impact.outfits.length} 套关联穿搭将重新判断状态。`
                          : `以下 ${impact.outfits.length} 套关联穿搭将失效，组合仍保留。`}
                    </p>
                    <ul className="max-h-40 overflow-y-auto list-disc pl-5">
                      {impact.outfits.map((outfit) => (
                        <li key={outfit.id}>{outfit.name}</li>
                      ))}
                    </ul>
                    {mode === "delete" && (
                      <p className="text-sm text-muted-foreground">
                        仅删除衣物需先从这些穿搭中移除或替换它。其他衣物不受影响。
                      </p>
                    )}
                  </div>
                )}
                {mode === "clear" && !impact.clearance && (
                  <form
                    id="clearance-form"
                    className="space-y-4"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void submit();
                    }}
                  >
                    <label htmlFor="clearance-date" className="block space-y-2">
                      清理日期
                      <Input
                        id="clearance-date"
                        type="date"
                        required
                        value={date}
                        onChange={(event) => setDate(event.target.value)}
                        disabled={pending}
                      />
                    </label>
                    <fieldset>
                      <legend className="field-legend">去向</legend>
                      <div className="filter-chips">
                        {dispositions.map((value) => (
                          <Button
                            type="button"
                            key={value}
                            disabled={pending}
                            variant={disposition === value ? "default" : "outline"}
                            aria-pressed={disposition === value}
                            onClick={() => setDisposition(value)}
                          >
                            {dispositionLabels[value]}
                          </Button>
                        ))}
                      </div>
                    </fieldset>
                    <label htmlFor="clearance-reason" className="block space-y-2">
                      清理原因
                      <Textarea
                        id="clearance-reason"
                        maxLength={1000}
                        value={reason}
                        onChange={(event) => setReason(event.target.value)}
                        disabled={pending}
                      />
                    </label>
                  </form>
                )}
                {mode === "clear" && impact.clearance && (
                  <p>
                    当前去向：{dispositionLabels[impact.clearance.disposition]}
                    。恢复后衣物回到在用衣橱，此次清理记录仍保留。
                  </p>
                )}
              </>
            )}
            {error && (
              <p role="alert" className="feedback-error">
                {error}
              </p>
            )}
            {(stale || (!impact && !pending)) && (
              <Button
                variant="outline"
                disabled={pending}
                onClick={() => mode && void preview(mode)}
              >
                重新读取并确认影响
              </Button>
            )}
          </div>
          <footer className="prototype-dialog-foot">
            <Button variant="outline" disabled={pending} onClick={() => setMode(null)}>
              取消
            </Button>
            {mode === "clear" &&
              impact &&
              (impact.clearance ? (
                <Button disabled={pending || stale} onClick={() => void submit()}>
                  恢复为在用
                </Button>
              ) : (
                <Button form="clearance-form" type="submit" disabled={pending || stale}>
                  确认清理
                </Button>
              ))}
            {mode === "delete" && impact && (
              <>
                <Button
                  disabled={pending || stale || impact.outfits.length > 0}
                  onClick={() => void submit(false)}
                >
                  仅删除这件衣物
                </Button>
                {impact.outfits.length > 0 && (
                  <Button
                    variant="destructive"
                    disabled={pending || stale}
                    onClick={() => void submit(true)}
                  >
                    删除衣物及关联穿搭
                  </Button>
                )}
              </>
            )}
          </footer>
        </DialogContent>
      </Dialog>
    </>
  );
}
