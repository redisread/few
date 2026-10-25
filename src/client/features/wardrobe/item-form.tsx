import { categories, categoryLabels, garmentTypes } from "@shared/garment-types";
import type { Bootstrap, ItemDetail } from "@shared/item-contracts";
import { ArrowLeft, LoaderCircle, Save } from "lucide-react";
import { Link, type LoaderFunctionArgs, useLoaderData } from "react-router";
import { authenticated } from "@/app/loaders";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ImagePicker } from "@/features/media/image-picker";
import { api } from "@/lib/http";
import { ItemOptionalFields } from "./item-optional-fields";
import { TypeChangeDialog } from "./type-change-dialog";
import { type ItemFormData, useItemForm } from "./use-item-form";
export async function itemFormLoader({ params }: LoaderFunctionArgs): Promise<ItemFormData> {
  return authenticated(async () => {
    const bootstrap = await api<Bootstrap>("/bootstrap", { method: "POST", body: "{}" });
    const item = params.id ? (await api<{ item: ItemDetail }>(`/items/${params.id}`)).item : null;
    return { ...bootstrap, item };
  });
}
export function ItemForm() {
  const initial = useLoaderData<typeof itemFormLoader>();
  return <ItemFormFields key={initial.item?.id ?? "new"} initial={initial} />;
}
function ItemFormFields({ initial }: { initial: ItemFormData }) {
  const {
    typeChange,
    closeTypeChange,
    revision,
    setRevision,
    error,
    pending,
    imageBusy,
    setImageBusy,
    imageIds,
    setImageIds,
    conflict,
    submit,
    refreshVersion,
  } = useItemForm(initial);
  return (
    <section className="item-editor">
      <Link to="/" className="text-link inline-flex gap-2 items-center mb-6">
        <ArrowLeft size={18} />
        返回衣橱
      </Link>
      <h1 className="text-3xl font-bold">{initial.item ? "编辑衣物" : "添加衣物"}</h1>
      <p className="mt-2 text-muted-foreground">先记录名称与类型，其他信息可以慢慢补充。</p>
      <form onSubmit={submit} className="mt-8 space-y-6">
        <ImagePicker value={imageIds} onChange={setImageIds} onBusyChange={setImageBusy} />
        <div className="space-y-2">
          <Label htmlFor="item-name">
            衣物名称 <span aria-hidden="true">*</span>
          </Label>
          <Input
            defaultValue={initial.item?.name}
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
            defaultValue={initial.item?.typeId ?? ""}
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
          initialItem={initial.item}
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
      {typeChange && (
        <TypeChangeDialog
          initial={typeChange.plan}
          draft={typeChange.draft}
          onClose={closeTypeChange}
        />
      )}
    </section>
  );
}
