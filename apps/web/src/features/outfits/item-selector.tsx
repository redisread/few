import {
  type Category,
  categoryLabels,
  garmentTypes,
  seasonLabels,
  seasons,
} from "@palette/api/garment-types";
import type { ItemList, ItemSummary, Scene } from "@palette/api/item-contracts";
import { useEffect, useState } from "react";
import { Button } from "../../components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import { Input } from "../../components/ui/input";
import { api } from "../../lib/http";
export function ItemSelector({
  category,
  scenes,
  selected,
  onToggle,
  onClose,
}: {
  category: Category;
  scenes: Scene[];
  selected: string[];
  onToggle: (item: ItemSummary) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [season, setSeason] = useState<string[]>([]);
  const [scene, setScene] = useState("");
  const [cursor, setCursor] = useState("");
  const [result, setResult] = useState<ItemList | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      setError("");
      const query = new URLSearchParams({ category, q, limit: "20" });
      if (type) query.set("type", type);
      if (season.length) query.set("season", season.join(","));
      if (scene) query.set("scene", scene);
      if (cursor) query.set("cursor", cursor);
      void api<ItemList>(`/items?${query}`, { signal: controller.signal })
        .then(setResult)
        .catch((cause) => {
          if (!controller.signal.aborted)
            setError(cause instanceof Error ? cause.message : "加载失败");
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [category, q, type, season, scene, cursor]);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-w-2xl max-h-[85dvh] overflow-auto">
        <DialogHeader>
          <DialogTitle>选择{categoryLabels[category]}</DialogTitle>
          <DialogDescription>仅展示在用衣物，已选单品可以再次点击移除。</DialogDescription>
        </DialogHeader>
        <Input
          aria-label="搜索可选衣物"
          placeholder="搜索名称、品牌或颜色"
          value={q}
          onChange={(event) => {
            setQ(event.target.value);
            setCursor("");
          }}
        />
        <div className="flex flex-wrap gap-3">
          <label>
            类型{" "}
            <select
              className="native-select"
              value={type}
              onChange={(event) => {
                setType(event.target.value);
                setCursor("");
              }}
            >
              <option value="">全部</option>
              {garmentTypes
                .filter((value) => value.category === category)
                .map((value) => (
                  <option key={value.id} value={value.id}>
                    {value.name}
                  </option>
                ))}
            </select>
          </label>
          <fieldset>
            <legend>季节（可多选）</legend>
            <div className="filter-chips">
              <Button
                size="sm"
                variant={season.length ? "outline" : "default"}
                aria-pressed={!season.length}
                onClick={() => {
                  setSeason([]);
                  setCursor("");
                }}
              >
                全部
              </Button>
              {seasons.map((value) => (
                <Button
                  key={value}
                  size="sm"
                  variant={season.includes(value) ? "default" : "outline"}
                  aria-pressed={season.includes(value)}
                  onClick={() => {
                    setSeason((previous) =>
                      seasons.filter((s) =>
                        s === value ? !previous.includes(s) : previous.includes(s),
                      ),
                    );
                    setCursor("");
                  }}
                >
                  {seasonLabels[value]}
                </Button>
              ))}
            </div>
          </fieldset>
          <label>
            场景{" "}
            <select
              className="native-select"
              value={scene}
              onChange={(event) => {
                setScene(event.target.value);
                setCursor("");
              }}
            >
              <option value="">全部</option>
              {scenes.map((value) => (
                <option key={value.id} value={value.id}>
                  {value.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        {loading && <p role="status">正在加载…</p>}
        {error && (
          <p role="alert" className="feedback-error">
            {error}
          </p>
        )}
        <div className="space-y-2">
          {result?.items.map((item) => (
            <label key={item.id} className="outfit-member cursor-pointer">
              <span>{item.name}</span>
              <input
                type="checkbox"
                checked={selected.includes(item.id)}
                onChange={() => onToggle(item)}
              />
            </label>
          ))}
          {result?.items.length === 0 && (
            <p className="text-muted-foreground">没有符合条件的衣物。</p>
          )}
        </div>
        <div className="flex gap-3 justify-end">
          {cursor && (
            <Button variant="outline" onClick={() => setCursor("")}>
              第一页
            </Button>
          )}
          {result?.nextCursor && (
            <Button variant="outline" onClick={() => setCursor(result.nextCursor ?? "")}>
              下一页
            </Button>
          )}
          <Button onClick={onClose}>完成选择</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
