import { categories, categoryLabels, garmentTypes } from "@palette/api/garment-types";
import type { Bootstrap, ItemDetail } from "@palette/api/item-contracts";
import { LoaderCircle, Save } from "lucide-react";
import { useState } from "react";
import type { LoaderFunctionArgs } from "react-router";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { api } from "../../lib/http";
import { useDialogData } from "../../navigation/async-dialog";
import { authenticated } from "../../navigation/loaders";
import { RouteDialog } from "../../navigation/route-dialog";
import { ImagePicker } from "../media/image-picker";
import { ItemOptionalFields } from "./item-optional-fields";
import { TypeChangeDialog } from "./type-change-dialog";
import { type ItemFormData, useItemForm } from "./use-item-form";
export async function itemFormLoader({
  params,
  request,
}: LoaderFunctionArgs): Promise<ItemFormData> {
  return authenticated(async () => {
    const [bootstrap, result] = await Promise.all([
      api<Bootstrap>("/scenes", { signal: request.signal }),
      params.id
        ? api<{ item: ItemDetail }>(`/items/${params.id}`, { signal: request.signal })
        : Promise.resolve(null),
    ]);
    const item = result?.item ?? null;
    return { ...bootstrap, item };
  });
}
export function ItemForm() {
  const initial = useDialogData<typeof itemFormLoader>();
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
  const [expanded, setExpanded] = useState(Boolean(initial.item));
  return (
    <RouteDialog
      title={initial.item ? "编辑衣物" : "添加衣物"}
      closeTo={initial.item ? `/items/${initial.item.id}` : "/"}
      busy={pending || imageBusy}
      footer={
        <>
          <Button
            variant="ghost"
            aria-expanded={expanded}
            aria-controls="item-optional"
            onClick={() => setExpanded(!expanded)}
          >
            补充可选信息
          </Button>
          {conflict ? (
            <Button disabled={pending || imageBusy} onClick={refreshVersion}>
              刷新版本并保留输入
            </Button>
          ) : (
            <Button type="submit" form="item-form" disabled={pending || imageBusy}>
              {pending ? <LoaderCircle className="animate-spin" /> : <Save />}
              {pending ? "正在保存…" : "保存衣物"}
            </Button>
          )}
        </>
      }
    >
      <form id="item-form" onSubmit={submit} className="space-y-5">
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
        <div id="item-optional" hidden={!expanded}>
          <ItemOptionalFields
            initialScenes={initial.scenes}
            initialItem={initial.item}
            revision={revision}
            onRevision={setRevision}
          />
        </div>
        {error && (
          <p role="alert" className="feedback-error">
            {error}
          </p>
        )}
      </form>
      {typeChange && (
        <TypeChangeDialog
          initial={typeChange.plan}
          draft={typeChange.draft}
          onClose={closeTypeChange}
        />
      )}
    </RouteDialog>
  );
}
