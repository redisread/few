import { categories, categoryLabels, garmentTypes } from "@shared/garment-types";
import type { Bootstrap } from "@shared/item-contracts";
import { itemInputSchema } from "@shared/item-input";
import { ArrowLeft, LoaderCircle, Save } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Link, useLoaderData, useNavigate } from "react-router";
import { authenticated } from "@/app/loaders";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ImagePicker } from "@/features/media/image-picker";
import { ApiError, api } from "@/lib/http";
import { ItemOptionalFields } from "./item-optional-fields";
export async function itemFormLoader() {
  return authenticated(() => api<Bootstrap>("/bootstrap", { method: "POST", body: "{}" }));
}
export function ItemForm() {
  const initial = useLoaderData<typeof itemFormLoader>();
  const [revision, setRevision] = useState(initial.revision);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);
  const [imageIds, setImageIds] = useState<string[]>([]);
  const [conflict, setConflict] = useState(false);
  const navigate = useNavigate();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const value = (key: string) => String(form.get(key) ?? "");
    const price = value("price").trim();
    if (price && !/^\d+(\.\d{1,2})?$/.test(price)) {
      setError("价格请填写非负金额，最多两位小数。");
      return;
    }
    const parsed = itemInputSchema.safeParse({
      imageIds,
      name: value("name"),
      typeId: value("typeId"),
      brand: value("brand"),
      colorName: value("colorName"),
      notes: value("notes"),
      priceFen: price ? Math.round(Number(price) * 100) : null,
      purchasedOn: value("purchasedOn") || null,
      seasons: form.getAll("seasons"),
      sceneIds: form.getAll("sceneIds"),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "请检查填写内容");
      return;
    }
    setPending(true);
    try {
      const result = await api<{ id: string }>("/items", {
        method: "POST",
        body: JSON.stringify({ revision, item: parsed.data }),
      });
      navigate(`/items/${result.id}`, { replace: true });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "保存失败，请重试");
      setConflict(cause instanceof ApiError && cause.status === 409);
    } finally {
      setPending(false);
    }
  }
  async function refreshVersion() {
    setPending(true);
    try {
      const latest = await api<Bootstrap>("/bootstrap", { method: "POST", body: "{}" });
      setRevision(latest.revision);
      setConflict(false);
      setError("衣橱版本已刷新，输入已保留。请再次保存。");
    } catch {
      setError("刷新失败，请重试。");
    } finally {
      setPending(false);
    }
  }
  return (
    <section className="item-editor">
      <Link to="/" className="text-link inline-flex gap-2 items-center mb-6">
        <ArrowLeft size={18} />
        返回衣橱
      </Link>
      <h1 className="text-3xl font-bold">添加衣物</h1>
      <p className="mt-2 text-muted-foreground">先记录名称与类型，其他信息可以慢慢补充。</p>
      <form onSubmit={submit} className="mt-8 space-y-6">
        <ImagePicker value={imageIds} onChange={setImageIds} onBusyChange={setImageBusy} />
        <div className="space-y-2">
          <Label htmlFor="item-name">
            衣物名称 <span aria-hidden="true">*</span>
          </Label>
          <Input
            autoFocus
            id="item-name"
            name="name"
            placeholder="例如：白色棉质衬衫"
            required
            maxLength={100}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="item-type">
            衣物类型 <span aria-hidden="true">*</span>
          </Label>
          <select
            id="item-type"
            name="typeId"
            className="native-select w-full"
            required
            defaultValue=""
          >
            <option value="" disabled>
              选择类型
            </option>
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
        </div>
        <ItemOptionalFields
          initialScenes={initial.scenes}
          revision={revision}
          onRevision={setRevision}
        />
        {error && (
          <p role="alert" className="feedback-error">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          {conflict ? (
            <Button type="button" disabled={pending || imageBusy} onClick={refreshVersion}>
              刷新版本并保留输入
            </Button>
          ) : (
            <Button type="submit" disabled={pending || imageBusy} className="palette-button">
              {pending ? <LoaderCircle className="animate-spin" /> : <Save />}
              {pending ? "正在保存…" : "保存衣物"}
            </Button>
          )}
          <Button variant="outline" asChild>
            <Link to="/">取消</Link>
          </Button>
        </div>
      </form>
    </section>
  );
}
