import { type Category, categories, categoryLabels } from "@few/api/garment-types";
import type { Bootstrap, ItemSummary } from "@few/api/item-contracts";
import { type OutfitDetail, type OutfitItem, outfitInputSchema } from "@few/api/outfit-contracts";
import { inspectOutfit, missingPartsText, outfitLimits } from "@few/domain/outfit-rules";
import { Plus, X } from "lucide-react";
import { useState } from "react";
import { type LoaderFunctionArgs, useNavigate } from "react-router";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { ApiError, api } from "../../lib/http";
import { useDialogData } from "../../navigation/async-dialog";
import { useCollectionHref } from "../../navigation/collection-navigation";
import { authenticated } from "../../navigation/loaders";
import { RouteDialog } from "../../navigation/route-dialog";
import { ImagePicker } from "../media/image-picker";
import { InlineItemRail } from "./inline-item-rail";
import { ItemSelector } from "./item-selector";
import { OutfitPreview } from "./outfit-preview";
import { outfitStatusLabels } from "./outfit-status-labels";
import { PaperDollStudio } from "./paper-doll-studio";
export async function loader({ params, request }: LoaderFunctionArgs) {
  return authenticated(async () => {
    const [bootstrap, result] = await Promise.all([
      api<Bootstrap>("/scenes", { signal: request.signal }),
      params.id
        ? api<{ outfit: OutfitDetail }>(`/outfits/${params.id}`, { signal: request.signal })
        : Promise.resolve(null),
    ]);
    const outfit = result?.outfit ?? null;
    return {
      ...bootstrap,
      outfit,
      studio: new URL(request.url).searchParams.get("studio") === "1",
    };
  });
}
export function Component() {
  const data = useDialogData<typeof loader>();
  if (data.studio)
    return (
      <PaperDollStudio
        key={data.outfit?.id ?? "new"}
        revision={data.outfit?.revision ?? data.revision}
        outfit={data.outfit}
      />
    );
  return <Editor key={data.outfit?.id ?? "new"} data={data} />;
}
function Editor({ data }: { data: Awaited<ReturnType<typeof loader>> }) {
  const href = useCollectionHref();
  const navigate = useNavigate();
  const [name, setName] = useState(data.outfit?.name ?? "");
  const [items, setItems] = useState<OutfitItem[]>(data.outfit?.items ?? []);
  const [imageIds, setImageIds] = useState<string[]>(
    data.outfit?.imageId ? [data.outfit.imageId] : [],
  );
  const [revision, setRevision] = useState(data.outfit?.revision ?? data.revision);
  const [selecting, setSelecting] = useState<Category | null>(null);
  const [busy, setBusy] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const inspection = inspectOutfit(items);
  function toggle(item: ItemSummary) {
    setError("");
    if (items.some((entry) => entry.id === item.id)) {
      setItems(items.filter((entry) => entry.id !== item.id));
      return;
    }
    const limit = outfitLimits[item.category];
    if (limit === 1) {
      setItems([
        ...items.filter((entry) => entry.category !== item.category),
        { ...item, cleared: false },
      ]);
      return;
    }
    if (limit && items.filter((entry) => entry.category === item.category).length >= limit) {
      setError(`${categoryLabels[item.category]}最多${limit}件，请先取消一个已选单品。`);
      return;
    }
    setItems([...items, { ...item, cleared: false }]);
  }
  async function save() {
    const parsed = outfitInputSchema.safeParse({
      name,
      itemIds: items.map((item) => item.id),
      imageId: imageIds[0] ?? null,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "请检查输入");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await api<{ id: string }>(
        data.outfit ? `/outfits/${data.outfit.id}` : "/outfits",
        {
          method: data.outfit ? "PATCH" : "POST",
          body: JSON.stringify({ revision, outfit: parsed.data }),
        },
      );
      navigate(href(`/outfits/${result.id}`), { replace: true });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "保存失败");
      setConflict(cause instanceof ApiError && cause.status === 409);
    } finally {
      setBusy(false);
    }
  }
  async function refresh() {
    setBusy(true);
    try {
      const current = await api<Bootstrap>("/scenes", { cache: "no-store" });
      setRevision(current.revision);
      setConflict(false);
      setError("版本已刷新，已保留选择，请确认后再次保存。");
    } catch {
      setError("刷新失败，请重试。");
    } finally {
      setBusy(false);
    }
  }
  return (
    <RouteDialog
      title={data.outfit ? "编辑穿搭" : "创建穿搭"}
      wide
      closeTo={data.outfit ? `/outfits/${data.outfit.id}` : "/outfits"}
      busy={busy || imageBusy}
      footer={
        <>
          <Button
            variant="outline"
            disabled={busy || imageBusy}
            onClick={() =>
              navigate(href(data.outfit ? `/outfits/${data.outfit.id}` : "/outfits"), {
                replace: true,
              })
            }
          >
            取消
          </Button>
          <Button
            className="few-button"
            disabled={busy || imageBusy || inspection.conflicts.length > 0}
            onClick={conflict ? refresh : save}
          >
            {busy
              ? "请稍候…"
              : conflict
                ? "刷新版本并保留选择"
                : inspection.status === "draft"
                  ? "保存草稿"
                  : "保存穿搭"}
          </Button>
        </>
      }
    >
      <div className="outfit-editor-layout">
        <section className="space-y-6">
          <div className="space-y-2">
            <Label htmlFor="outfit-name">穿搭名称</Label>
            <Input
              id="outfit-name"
              value={name}
              maxLength={100}
              placeholder="例如：周末的轻松配方"
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <OutfitPreview items={items} />
          <p className="info-note">
            {inspection.status === "draft"
              ? missingPartsText(inspection.missingGroups)
              : `当前状态：${outfitStatusLabels[inspection.status]}`}
          </p>
          {categories.map((category) => (
            <section key={category} className="outfit-slot">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-semibold">
                  {categoryLabels[category]}{" "}
                  <span className="text-sm text-muted-foreground">
                    {inspection.counts[category]}
                    {outfitLimits[category] ? `/${outfitLimits[category]}` : "件"}
                  </span>
                </h2>
                <Button variant="outline" size="sm" onClick={() => setSelecting(category)}>
                  <Plus />
                  选择{categoryLabels[category]}
                </Button>
              </div>
              <InlineItemRail category={category} selected={items} onToggle={toggle} />
              <ul className="selected-items">
                {items
                  .filter((item) => item.category === category)
                  .map((item) => (
                    <li className="outfit-member" key={item.id}>
                      <span>
                        {item.name}
                        {item.cleared && <span className="text-destructive ml-2">已清理</span>}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`移除${item.name}`}
                        onClick={() =>
                          setItems(items.filter((selected) => selected.id !== item.id))
                        }
                      >
                        <X />
                      </Button>
                    </li>
                  ))}
              </ul>
            </section>
          ))}
        </section>
        <aside className="space-y-5">
          {inspection.conflicts.map((issue) => (
            <p role="alert" key={issue.category} className="feedback-error">
              {issue.label}最多{issue.limit}件，请移除多余单品。
            </p>
          ))}
          <section className="optional-fields">
            <h2>添加上身效果图（可选）</h2>
            <div className="pt-4">
              <ImagePicker
                value={imageIds}
                onChange={setImageIds}
                onBusyChange={setImageBusy}
                maxCount={1}
              />
            </div>
          </section>
          {error && (
            <p role="alert" className="feedback-error">
              {error}
            </p>
          )}
        </aside>
      </div>
      {selecting && (
        <ItemSelector
          key={selecting}
          category={selecting}
          scenes={data.scenes}
          selected={items.map((item) => item.id)}
          onToggle={toggle}
          onClose={() => setSelecting(null)}
        />
      )}
    </RouteDialog>
  );
}
