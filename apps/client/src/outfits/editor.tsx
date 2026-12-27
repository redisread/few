import { type Category, categoryLabels, garmentTypes } from "@palette/api/garment-types";
import { mutationConflictCodes } from "@palette/api/http";
import type { Scene } from "@palette/api/item-contracts";
import { type OutfitItem, outfitInputSchema } from "@palette/api/outfit-contracts";
import { inspectOutfit, outfitLimits } from "@palette/domain/outfit-rules";
import { effect, Image, Picker, signal, Text, View } from "nsh";
import { ApiError } from "../api.ts";
import { type CropDraft, PhotoCropDialog } from "../items/photo-crop-dialog.tsx";
import { observeAndroidBack } from "../navigation.ts";
import { isAccountError } from "../owner.ts";
import { type CropSettings, defaultCrop } from "../photo-crop.ts";
import { capturePhoto, isWeb, renderPhoto } from "../platform.ts";
import { Action, Field, headerRole } from "../ui.tsx";
import { MAX_PHOTO_BYTES, type UploadPhoto, uploadPhotos } from "../upload.ts";
import { type ItemPage, OutfitPicker, type SelectionFilters } from "./picker.tsx";
import {
  type Detail,
  OutfitImage,
  OutfitMembers,
  OutfitPreview,
  OutfitStatusText,
  type OwnerProps,
} from "./presentation.tsx";
import { RecentOutfitItems } from "./recent-items.tsx";

type Photo = UploadPhoto & {
  url: string;
  adjustment?: { source: Blob; settings: CropSettings };
};
type QuickReplacement = {
  candidateId: string;
  canceled: boolean;
};
const modifiedElsewhere = "另一处已修改这套穿搭。当前输入仍在，请返回详情查看最新版本";

function sameItems(left: OutfitItem[], right: OutfitItem[]) {
  return left.length === right.length && left.every((item, index) => item.id === right[index]?.id);
}

export function OutfitEditor(
  props: OwnerProps & {
    outfit: Detail | null;
    onCancel: () => void;
    onSaved: (id: string) => void;
  },
) {
  const original = props.outfit;
  const source = signal(original);
  const revision = signal<number | null>(original?.revision ?? null);
  const unavailable = signal<string[]>([]);
  const recentRefresh = signal(0);
  const replacementRepairs = signal<Category[]>([]);
  const replacementCandidates = new Map<Category, QuickReplacement>();
  // Keep displaced IDs for every recheck until this editor closes.
  const displacedMemberIds = new Set<string>();
  const name = signal(original?.name ?? "");
  const items = signal<OutfitItem[]>(original?.items ?? []);
  const imageId = signal(original?.imageId ?? null);
  const photo = signal<Photo | null>(null);
  const photoCrop = signal<CropDraft | null>(null);
  const filters = signal<SelectionFilters>({ category: null, seasons: [] });
  const scenes = signal<Scene[] | null>(null);
  const itemPage = signal<ItemPage | null>(null);
  const busy = signal(false);
  const error = signal("");
  const confirm = signal(false);
  const saveState = signal<"ready" | "stale" | "changed" | "unknown">("ready");
  const lifetime = new AbortController();
  const { signal: abort } = lifetime;
  const previewItems = () => items().filter(({ id }) => !unavailable().includes(id));
  const inspection = () => inspectOutfit(previewItems());
  const replacementReview = () => {
    const available = previewItems();
    return replacementRepairs().filter(
      (part) => !available.some((item) => !item.cleared && item.category === part),
    );
  };
  const hasUnavailable = () => items().some(({ id }) => unavailable().includes(id));
  const selectedIds = () => new Set(items().map(({ id }) => id));
  const cropDialogs = () => {
    const draft = photoCrop();
    return draft ? [draft] : [];
  };
  const disabled = () => busy() || photoCrop() !== null || confirm() || saveState() === "unknown";
  const canSave = () =>
    !disabled() && saveState() === "ready" && !hasUnavailable() && !replacementReview().length;

  effect(() => () => {
    lifetime.abort();
    const url = photo()?.url;
    if (url) URL.revokeObjectURL(url);
  });

  function showError(cause: unknown, fallback: string) {
    if (abort.aborted) return;
    if (isAccountError(cause)) props.onAccountChange();
    else error.set(cause instanceof ApiError ? cause.message : fallback);
  }

  async function choose(next: SelectionFilters, cursor: string | null = null) {
    if (disabled()) return;
    if (!cursor) itemPage.set(null);
    filters.set(next);
    busy.set(true);
    error.set("");
    try {
      const query = {
        category: next.category ?? undefined,
        type: next.type,
        season: next.seasons.join(","),
        scene: next.scene,
      };
      const result = await props.api.list(cursor, abort, query);
      abort.throwIfAborted();
      const prior = cursor ? itemPage() : null;
      if (prior) {
        const fresh = await props.api.list(null, abort, query);
        abort.throwIfAborted();
        if (prior.revision !== result.revision || fresh.revision !== result.revision) {
          itemPage.set(fresh);
          return;
        }
      }
      const previous = prior?.items ?? [];
      const seen = new Set(previous.map((item) => item.id));
      itemPage.set({
        ...result,
        items: [...previous, ...result.items.filter((item) => !seen.has(item.id))],
      });
    } catch (cause) {
      showError(cause, "读取可选衣物失败，请重试");
    } finally {
      busy.set(false);
    }
  }

  async function loadScenes() {
    if (disabled()) return;
    busy.set(true);
    error.set("");
    try {
      const data = await props.api.bootstrap(abort);
      abort.throwIfAborted();
      scenes.set(data.scenes);
    } catch (cause) {
      showError(cause, "读取场景失败，请重试");
    } finally {
      busy.set(false);
    }
  }

  function removeMember(id: string) {
    const member = items().find((item) => item.id === id);
    const replacement = member && replacementCandidates.get(member.category);
    if (member && replacement?.candidateId === id) {
      replacementCandidates.set(member.category, { ...replacement, canceled: true });
    }
    unavailable.update((ids) => ids.filter((candidate) => candidate !== id));
    items.update((all) => all.filter((item) => item.id !== id));
  }

  function toggle(
    item: ItemPage["items"][number],
    observedRevision: number | undefined,
    replaceSingle: boolean,
  ) {
    if (disabled()) return;
    const acceptedRevision = revision();
    if (
      replaceSingle &&
      acceptedRevision !== null &&
      observedRevision !== undefined &&
      observedRevision < acceptedRevision
    ) {
      recentRefresh.update((value) => value + 1);
      return "衣橱已更新，正在重新读取最近衣物";
    }
    const selected = items();
    if (selected.some(({ id }) => id === item.id)) {
      removeMember(item.id);
      return;
    }
    if (!replaceSingle) error.set("");
    const limit = outfitLimits[item.category];
    const replacing = replaceSingle && limit === 1;
    const kept = replacing
      ? selected.filter(({ category }) => category !== item.category)
      : selected;
    if (!replacing && limit !== undefined && inspection().counts[item.category] >= limit) {
      return `${categoryLabels[item.category]}最多选 ${limit} 件，请先移除一件`;
    }
    if (kept.length >= 40) {
      return "一套穿搭最多 40 件单品";
    }
    if (kept.length < selected.length) {
      for (const previous of selected) {
        if (previous.category === item.category) displacedMemberIds.add(previous.id);
      }
    }
    if (kept.length < selected.length || replacementCandidates.has(item.category)) {
      replacementCandidates.set(item.category, { candidateId: item.id, canceled: false });
    }
    unavailable.update((ids) => ids.filter((id) => kept.some((member) => member.id === id)));
    if (acceptedRevision === null && observedRevision !== undefined) {
      revision.set(observedRevision);
      if (!replaceSingle) recentRefresh.update((value) => value + 1);
    }
    items.set([...kept, { ...item, cleared: false }]);
  }

  function setPhoto(next: Photo | null) {
    const existing = photo()?.url;
    if (existing) URL.revokeObjectURL(existing);
    photo.set(next);
    imageId.set(null);
  }

  async function choosePhoto(camera: boolean) {
    if (disabled()) return;
    busy.set(true);
    error.set("");
    try {
      const [file] = camera
        ? await capturePhoto()
        : (
            await Picker.pickImages({ multiple: false, limit: 1, maxDimension: 2048, quality: 0.9 })
          ).map((entry) => entry.file);
      if (!file) return;
      abort.throwIfAborted();
      const jpeg = await renderPhoto(file);
      const bytes = new Uint8Array(await jpeg.arrayBuffer());
      abort.throwIfAborted();
      if (!bytes.length || bytes.length > MAX_PHOTO_BYTES) {
        error.set("效果图最大 8 MB，请换一张");
        return;
      }
      setPhoto({ key: crypto.randomUUID(), bytes, url: URL.createObjectURL(jpeg) });
    } catch (cause) {
      showError(cause, camera ? "无法拍摄效果图，请检查相机权限" : "无法读取效果图，请选择另一张");
    } finally {
      busy.set(false);
    }
  }

  async function adjustPhoto() {
    if (disabled()) return;
    const id = imageId();
    const pending = photo();
    const adjustment = pending?.adjustment;
    if (!id && !adjustment) return;
    busy.set(true);
    error.set("");
    try {
      const source = adjustment?.source ?? (id ? await props.api.image(id, abort) : null);
      abort.throwIfAborted();
      if (!source) return;
      photoCrop.set({
        source,
        previewUrl: pending?.url,
        settings: adjustment?.settings ?? defaultCrop,
        apply: async (jpeg, settings) => {
          const bytes = new Uint8Array(await jpeg.arrayBuffer());
          abort.throwIfAborted();
          if (!bytes.length || bytes.length > MAX_PHOTO_BYTES) throw Error("效果图超过大小限制");
          setPhoto({
            key: crypto.randomUUID(),
            bytes,
            url: URL.createObjectURL(jpeg),
            adjustment: { source, settings },
          });
        },
      });
    } catch (cause) {
      showError(cause, "无法读取效果图，请重试");
    } finally {
      busy.set(false);
    }
  }

  function close() {
    if (busy() || photoCrop()) return;
    const dirty =
      name() !== (original?.name ?? "") ||
      !sameItems(items(), original?.items ?? []) ||
      imageId() !== (original?.imageId ?? null) ||
      photo() !== null;
    if (dirty) confirm.set(true);
    else props.onCancel();
  }

  async function verifyRevision() {
    if (disabled()) return;
    busy.set(true);
    error.set("");
    try {
      const before = source();
      const current = before ? await props.api.outfit(before.id, abort) : null;
      const selected = items();
      const keptIds = new Set(selected.map((item) => item.id));
      if (
        before &&
        current &&
        (current.name !== before.name ||
          current.imageId !== before.imageId ||
          !sameItems(current.items, before.items) ||
          current.items.some(
            (item, index) =>
              displacedMemberIds.has(item.id) &&
              !keptIds.has(item.id) &&
              item.category !== before.items[index]?.category,
          ))
      ) {
        saveState.set("changed");
        return;
      }
      const currentRevision = current?.revision ?? (await props.api.bootstrap(abort)).revision;
      const savedItems = new Map(current?.items.map((item) => [item.id, item]));
      const blocked: string[] = [];
      const review = new Set(replacementRepairs());
      const checkedCancellations: Category[] = [];

      async function readCandidate(id: string) {
        try {
          const latest = await props.api.outfitCandidate(id, abort);
          if (latest.revision !== currentRevision) throw new Error("衣物版本在核对时变化");
          return latest;
        } catch (cause) {
          if (cause instanceof ApiError && cause.status === 404) return null;
          throw cause;
        }
      }

      for (const [part, replacement] of replacementCandidates) {
        if (!replacement.canceled) continue;
        const saved = savedItems.get(replacement.candidateId);
        const candidate = saved ?? (await readCandidate(replacement.candidateId));
        const category =
          candidate && garmentTypes.find(({ id }) => id === candidate.typeId)?.category;
        if (!candidate || candidate.cleared || category !== part) review.add(part);
        else if (!review.has(part)) checkedCancellations.push(part);
      }

      const refreshed: OutfitItem[] = [];
      for (let offset = 0; offset < selected.length; offset += 4) {
        const batch = await Promise.all(
          selected.slice(offset, offset + 4).map(async (item) => {
            const replacing = replacementCandidates.get(item.category)?.candidateId === item.id;
            const stillFits = (category: Category, cleared: boolean) =>
              !replacing || (!cleared && category === item.category);
            const saved = savedItems.get(item.id);
            if (saved && stillFits(saved.category, saved.cleared)) return saved;
            if (!saved) {
              const latest = await readCandidate(item.id);
              const part = latest && garmentTypes.find(({ id }) => id === latest.typeId)?.category;
              if (latest && part && !latest.cleared && stillFits(part, false)) {
                return {
                  ...latest,
                  category: part,
                  imageId: latest.imageIds[0] ?? null,
                  cleared: false,
                };
              }
            }
            if (replacing) review.add(item.category);
            blocked.push(item.id);
            return item;
          }),
        );
        refreshed.push(...batch);
      }
      abort.throwIfAborted();
      items.set(refreshed);
      unavailable.set(blocked);
      itemPage.set(null);
      replacementRepairs.set([...review]);
      for (const part of checkedCancellations) replacementCandidates.delete(part);
      recentRefresh.update((value) => value + 1);
      source.set(current);
      revision.set(currentRevision);
      saveState.set("ready");
      if (blocked.length && !replacementReview().length) {
        error.set("部分新选衣物已不可用，请移除后重新选择");
      }
    } catch (cause) {
      showError(cause, "无法核对最新版本，请重试");
    } finally {
      busy.set(false);
    }
  }

  async function save() {
    if (!canSave()) return;
    const input = outfitInputSchema.safeParse({
      name: name(),
      itemIds: items().map(({ id }) => id),
      imageId: imageId(),
    });
    if (!input.success || inspection().conflicts.length) {
      error.set(
        input.success
          ? "所选衣物超过部位上限"
          : (input.error.issues[0]?.message ?? "请检查穿搭内容"),
      );
      return;
    }
    busy.set(true);
    error.set("");
    let submitted = false;
    try {
      const pending = photo();
      let asset = input.data.imageId;
      if (pending) {
        const [uploaded] = await uploadPhotos(
          props.api,
          [pending],
          (key, update) => {
            photo.update((value) => (value?.key === key ? { ...value, ...update } : value));
          },
          abort,
        );
        asset = uploaded ?? null;
      }
      const expectedRevision = revision() ?? (await props.api.bootstrap(abort)).revision;
      abort.throwIfAborted();
      submitted = true;
      const result = await props.api.saveOutfit(
        source()?.id ?? null,
        expectedRevision,
        { ...input.data, imageId: asset },
        abort,
      );
      abort.throwIfAborted();
      props.onSaved(result.id);
    } catch (cause) {
      if (abort.aborted) return;
      if (submitted && cause instanceof ApiError && cause.code === mutationConflictCodes.revision) {
        saveState.set("stale");
        error.set("衣橱已有更新。修改内容已保留，请先核对版本");
      } else if (
        submitted &&
        cause instanceof ApiError &&
        cause.code === mutationConflictCodes.asset
      ) {
        const pending = photo();
        if (pending?.ready) photo.set({ ...pending, ready: undefined, slot: undefined });
        error.set(cause.message);
      } else if (submitted && (!(cause instanceof ApiError) || cause.status >= 500)) {
        saveState.set("unknown");
        error.set("保存结果未知。请返回穿搭查看，避免重复提交");
      } else showError(cause, "保存未完成，当前输入已保留，可以重试");
    } finally {
      busy.set(false);
    }
  }

  effect(() =>
    observeAndroidBack(() => {
      if (confirm()) confirm.set(false);
      else close();
      return true;
    }),
  );

  return (
    <View class="gap-4 rounded-2xl bg-[#FFFEF9] p-4">
      <Text role={headerRole} class="text-xl font-semibold">
        {original ? "编辑穿搭" : "新建穿搭"}
      </Text>
      <Field
        label="穿搭名称"
        limit={100}
        value={name()}
        onChange={name.set}
        disabled={disabled()}
      />
      <OutfitStatusText status={inspection().status} missingGroups={inspection().missingGroups} />
      <OutfitPreview
        api={props.api}
        onAccountChange={props.onAccountChange}
        items={previewItems()}
      />
      <OutfitMembers
        items={items()}
        unavailable={unavailable()}
        onRemove={(id) => {
          error.set("");
          removeMember(id);
        }}
        disabled={disabled()}
      />
      <RecentOutfitItems
        api={props.api}
        onAccountChange={props.onAccountChange}
        selected={selectedIds()}
        disabled={disabled()}
        refresh={recentRefresh()}
        replacementReview={replacementReview()}
        onSelect={(item, observedRevision) => toggle(item, observedRevision, true)}
      />
      <OutfitPicker
        filters={filters()}
        page={itemPage()}
        scenes={scenes()}
        selected={selectedIds()}
        disabled={disabled()}
        onChange={choose}
        onScenes={loadScenes}
        onSelect={(item) => {
          const issue = toggle(item, itemPage()?.revision, false);
          if (issue) error.set(issue);
        }}
      />
      <Text role={headerRole} class="font-semibold">
        上身效果图
      </Text>
      {photo() ? (
        <Image
          role="image"
          src={photo()?.url}
          accessibilityLabel="待保存的穿搭效果图"
          class="h-56 w-full"
          style={{ objectFit: "contain" }}
        />
      ) : imageId() ? (
        <OutfitImage
          api={props.api}
          onAccountChange={props.onAccountChange}
          id={imageId() ?? ""}
          label="穿搭效果图"
        />
      ) : null}
      <View class="flex-row flex-wrap gap-2">
        <Action label="选择效果图" onPress={() => choosePhoto(false)} disabled={disabled()} />
        {!isWeb ? (
          <Action label="拍摄效果图" onPress={() => choosePhoto(true)} disabled={disabled()} />
        ) : null}
        {imageId() || photo()?.adjustment ? (
          <Action label="调整图片" onPress={adjustPhoto} disabled={disabled()} />
        ) : null}
        {photo() || imageId() ? (
          <Action label="移除效果图" onPress={() => setPhoto(null)} disabled={disabled()} />
        ) : null}
      </View>
      {saveState() === "changed" ? (
        <Text role="alert" class="text-[#9A332D]">
          {modifiedElsewhere}
        </Text>
      ) : null}
      {error() ? (
        <Text role="alert" class="text-[#9A332D]">
          {error()}
        </Text>
      ) : null}
      {replacementReview().length ? (
        <Text class="text-[#9A332D]">请完成快捷替换后再保存。</Text>
      ) : null}
      {confirm() ? (
        <View class="gap-2">
          <Text>离开会放弃本次未保存的修改。</Text>
          <Action label="放弃修改并返回" onPress={props.onCancel} />
          <Action label="继续编辑" onPress={() => confirm.set(false)} />
        </View>
      ) : (
        <View class="flex-row flex-wrap gap-2">
          {saveState() === "stale" ? (
            <Action label="核对最新版本" onPress={verifyRevision} disabled={busy()} />
          ) : null}
          <Action
            label={busy() ? "处理中…" : inspection().status === "draft" ? "保存草稿" : "保存穿搭"}
            disabled={!canSave()}
            onPress={save}
            primary
          />
          <Action label="返回" onPress={close} disabled={busy() || photoCrop() !== null} />
        </View>
      )}
      <Each of={cropDialogs()} key={(draft) => draft}>
        {(draft) => <PhotoCropDialog draft={draft()} onClose={() => photoCrop.set(null)} />}
      </Each>
    </View>
  );
}
