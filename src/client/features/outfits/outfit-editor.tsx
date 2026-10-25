import { type Category, categories, categoryLabels } from "@shared/garment-types";
import type { Bootstrap } from "@shared/item-contracts";
import { type OutfitDetail, type OutfitItem, outfitInputSchema } from "@shared/outfit-contracts";
import {
  inspectOutfit,
  missingPartsText,
  outfitLimits,
  outfitStatusLabels,
} from "@shared/outfit-rules";
import { ArrowLeft, Plus, X } from "lucide-react";
import { useState } from "react";
import { Link, type LoaderFunctionArgs, useLoaderData, useNavigate } from "react-router";
import { authenticated } from "@/app/loaders";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ImagePicker } from "@/features/media/image-picker";
import { ApiError, api } from "@/lib/http";
import { ItemSelector } from "./item-selector";
import { OutfitPreview } from "./outfit-preview";
export async function loader({ params }: LoaderFunctionArgs) {
  return authenticated(async () => {
    const bootstrap = await api<Bootstrap>("/bootstrap", { method: "POST", body: "{}" });
    const outfit = params.id
      ? (await api<{ outfit: OutfitDetail }>(`/outfits/${params.id}`)).outfit
      : null;
    return { ...bootstrap, outfit };
  });
}
export function Component() {
  const data = useLoaderData<typeof loader>();
  return <Editor key={data.outfit?.id ?? "new"} data={data} />;
}
function Editor({ data }: { data: Awaited<ReturnType<typeof loader>> }) {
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
      navigate(`/outfits/${result.id}`, { replace: true });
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
      const current = await api<Bootstrap>("/scenes");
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
    <>
      <Link to="/outfits" className="text-link inline-flex gap-2 mb-6">
        <ArrowLeft size={18} />
        返回穿搭
      </Link>
      <h1 className="text-3xl font-bold mb-6">{data.outfit ? "编辑穿搭" : "创建穿搭"}</h1>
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
              <ul className="space-y-2 mt-3">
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
          <OutfitPreview items={items} imageId={imageIds[0]} />
          <p className="font-medium">当前状态：{outfitStatusLabels[inspection.status]}</p>
          {inspection.status === "draft" && <p>{missingPartsText(inspection.missingGroups)}</p>}
          {inspection.conflicts.map((issue) => (
            <p role="alert" key={issue.category} className="feedback-error">
              {issue.label}最多{issue.limit}件，请移除多余单品。
            </p>
          ))}
          <details className="optional-fields">
            <summary>添加上身效果图（可选）</summary>
            <div className="pt-4">
              <ImagePicker
                value={imageIds}
                onChange={setImageIds}
                onBusyChange={setImageBusy}
                maxCount={1}
              />
            </div>
          </details>
          {error && (
            <p role="alert" className="feedback-error">
              {error}
            </p>
          )}
          <Button
            className="w-full palette-button"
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
        </aside>
      </div>
      {selecting && (
        <ItemSelector
          key={selecting}
          category={selecting}
          scenes={data.scenes}
          selected={items.map((item) => item.id)}
          onToggle={(item) =>
            setItems(
              items.some((selected) => selected.id === item.id)
                ? items.filter((selected) => selected.id !== item.id)
                : [...items, { ...item, cleared: false }],
            )
          }
          onClose={() => setSelecting(null)}
        />
      )}
    </>
  );
}
