import {
  categories,
  categoryLabels,
  garmentTypes,
  seasonLabels,
  seasons,
} from "@palette/api/garment-types";
import type { Scene } from "@palette/api/item-contracts";
import { SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { Button } from "../../components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "../../components/ui/dialog";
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
      if (key === "category") next.delete("type");
      if (key === "season" && value) {
        const selected = (previous.get("season") ?? "").split(",").filter(Boolean);
        const updated = selected.includes(value)
          ? selected.filter((s) => s !== value)
          : [...selected, value];
        if (updated.length) next.set(key, seasons.filter((s) => updated.includes(s)).join(","));
        else next.delete(key);
      } else if (value) next.set(key, value);
      else next.delete(key);
      return next;
    });
  }
  function selected(key: string, value: string) {
    const current = draft.get(key) ?? "";
    return key === "season" && value ? current.split(",").includes(value) : current === value;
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
      <DialogContent className="prototype-dialog filter-sheet">
        <header className="prototype-dialog-head">
          <DialogTitle>筛选衣物</DialogTitle>
        </header>
        <div className="prototype-dialog-body">
          <DialogDescription>按季节、场景或类型缩小范围，选择后应用筛选。</DialogDescription>
          <div className="wardrobe-filter-fields">
            {[
              {
                key: "category",
                label: "大类",
                options: categories.map((id) => ({ id, name: categoryLabels[id] })),
              },
              {
                key: "type",
                label: "类型",
                options: garmentTypes.filter(
                  (type) => !draft.get("category") || type.category === draft.get("category"),
                ),
              },
              {
                key: "season",
                label: "季节（可多选）",
                options: seasons.map((id) => ({ id, name: seasonLabels[id] })),
              },
              { key: "scene", label: "场景", options: scenes },
            ].map((group) => (
              <fieldset key={group.key}>
                <legend className="field-legend">{group.label}</legend>
                <div className="filter-chips">
                  {[{ id: "", name: "全部" }, ...group.options].map((option) => (
                    <Button
                      size="sm"
                      key={option.id}
                      variant={selected(group.key, option.id) ? "default" : "outline"}
                      aria-pressed={selected(group.key, option.id)}
                      onClick={() => change(group.key, option.id)}
                    >
                      {option.name}
                    </Button>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>
        </div>
        <footer className="prototype-dialog-foot">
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
        </footer>
      </DialogContent>
    </Dialog>
  );
}
