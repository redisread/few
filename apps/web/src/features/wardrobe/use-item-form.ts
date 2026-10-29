import type { Bootstrap, ItemDetail } from "@palette/api/item-contracts";
import { type ItemInput, itemInputSchema } from "@palette/api/item-input";
import type { TypeChangePlan } from "@palette/api/type-changes";
import { type FormEvent, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { ApiError, api } from "../../lib/http";
import { useCollectionHref } from "../../navigation/collection-navigation";
export type ItemFormData = Bootstrap & { item: ItemDetail | null };
export function useItemForm(initial: ItemFormData) {
  const [typeChange, setTypeChange] = useState<{ plan: TypeChangePlan; draft: ItemInput } | null>(
    null,
  );
  const [revision, setRevision] = useState(initial.item?.revision ?? initial.revision);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);
  const [imageIds, setImageIds] = useState<string[]>(initial.item?.imageIds ?? []);
  const [conflict, setConflict] = useState(false);
  const location = useLocation();
  const href = useCollectionHref();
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
      colorHex: String(form.get("colorHex") || "") || null,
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
      if (initial.item && parsed.data.typeId !== initial.item.typeId) {
        const plan = await api<TypeChangePlan>(
          `/items/${initial.item.id}/type-change?typeId=${parsed.data.typeId}`,
        );
        if (plan.revision !== revision)
          throw new ApiError(409, "衣橱已发生变化，请刷新版本后重新确认。");
        if (plan.outfits.length) {
          setTypeChange({ plan, draft: parsed.data });
          return;
        }
      }
      const result = await api<{ id: string }>(
        initial.item ? `/items/${initial.item.id}` : "/items",
        {
          method: initial.item ? "PATCH" : "POST",
          body: JSON.stringify({ revision, item: parsed.data }),
        },
      );
      navigate(href(`/items/${result.id}${initial.item ? "" : "?created=1"}`), {
        replace: true,
        state: location.state,
      });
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
      const latest = await api<Bootstrap>("/scenes", { cache: "no-store" });
      setRevision(latest.revision);
      setConflict(false);
      setError("衣橱版本已刷新，输入已保留。请再次保存。");
    } catch {
      setError("刷新失败，请重试。");
    } finally {
      setPending(false);
    }
  }
  return {
    typeChange,
    closeTypeChange: () => setTypeChange(null),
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
  };
}
