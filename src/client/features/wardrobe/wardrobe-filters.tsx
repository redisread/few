import {
  categories,
  categoryLabels,
  garmentTypes,
  seasonLabels,
  seasons,
} from "@shared/garment-types";
import type { Scene } from "@shared/item-contracts";
import { SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
export function WardrobeFilters({
  params,
  scenes,
  onApply,
}: {
  params: URLSearchParams;
  scenes: Scene[];
  onApply: (params: URLSearchParams) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(() => new URLSearchParams(params));
  const count = ["category", "season", "scene", "type"].filter((key) => params.has(key)).length;
  function change(key: string, value: string) {
    setDraft((previous) => {
      const next = new URLSearchParams(previous);
      next.delete("cursor");
      if (value) next.set(key, value);
      else next.delete(key);
      return next;
    });
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        setOpen(value);
        if (value) setDraft(new URLSearchParams(params));
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">
          <SlidersHorizontal aria-hidden="true" />
          筛选{count > 0 && <span className="filter-count">{count}</span>}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>筛选衣物</DialogTitle>
        <DialogDescription>按季节、场景或类型缩小范围，选择后应用筛选。</DialogDescription>
        <div className="wardrobe-filter-fields">
          <label className="flex items-center gap-2 text-sm">
            季节
            <select
              className="native-select"
              value={draft.get("season") ?? ""}
              onChange={(event) => change("season", event.target.value)}
            >
              <option value="">全部季节</option>
              {seasons.map((season) => (
                <option key={season} value={season}>
                  {seasonLabels[season]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm">
            场景
            <select
              className="native-select"
              value={draft.get("scene") ?? ""}
              onChange={(event) => change("scene", event.target.value)}
            >
              <option value="">全部场景</option>
              {scenes.map((scene) => (
                <option key={scene.id} value={scene.id}>
                  {scene.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm">
            类型
            <select
              className="native-select"
              value={draft.get("type") ?? ""}
              onChange={(event) => change("type", event.target.value)}
            >
              <option value="">全部类型</option>
              {categories.map((category) => (
                <optgroup label={categoryLabels[category]} key={category}>
                  {garmentTypes
                    .filter((type) => type.category === category)
                    .map((type) => (
                      <option key={type.id} value={type.id}>
                        {type.name}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </label>
          <nav className="category-tabs" aria-label="衣物分类">
            <Button
              aria-pressed={!draft.get("category")}
              variant={!draft.get("category") ? "default" : "ghost"}
              onClick={() => change("category", "")}
            >
              全部
            </Button>
            {categories.map((category) => (
              <Button
                key={category}
                aria-pressed={draft.get("category") === category}
                variant={draft.get("category") === category ? "default" : "ghost"}
                onClick={() => change("category", category)}
              >
                {categoryLabels[category]}
              </Button>
            ))}
          </nav>
        </div>
        <div className="flex flex-wrap justify-end gap-3">
          <Button
            variant="ghost"
            onClick={() =>
              setDraft(new URLSearchParams(params.has("q") ? { q: params.get("q") ?? "" } : {}))
            }
          >
            重置筛选
          </Button>
          <DialogClose asChild>
            <Button variant="outline">取消</Button>
          </DialogClose>
          <Button
            onClick={() => {
              onApply(draft);
              setOpen(false);
            }}
          >
            应用筛选
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
