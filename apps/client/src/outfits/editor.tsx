import { type Category, categories, categoryLabels } from "@palette/api/garment-types";
import { type OutfitItem, outfitInputSchema } from "@palette/api/outfit-contracts";
import { inspectOutfit, outfitLimits } from "@palette/domain/outfit-rules";
import { effect, Image, Picker, signal, Text, View } from "nsh";
import { ApiError, type Client } from "../api.ts";
import { isAccountError, withOwner } from "../owner.ts";
import { capturePhoto, isWeb, renderPhoto } from "../platform.ts";
import { Action, Field, headerRole } from "../ui.tsx";
import { MAX_PHOTO_BYTES, type UploadPhoto, uploadPhotos } from "../upload.ts";
import {
  type Detail,
  OutfitImage,
  OutfitMembers,
  OutfitStatusText,
  type OwnerProps,
} from "./presentation.tsx";

type ItemPage = Awaited<ReturnType<Client["list"]>>;
type Photo = UploadPhoto & { url: string };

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
  const name = signal(original?.name ?? "");
  const items = signal<OutfitItem[]>(original?.items ?? []);
  const imageId = signal(original?.imageId ?? null);
  const photo = signal<Photo | null>(null);
  const category = signal<Category | null>(null);
  const itemPage = signal<ItemPage | null>(null);
  const busy = signal(false);
  const error = signal("");
  const confirm = signal(false);
  const saveState = signal<"ready" | "stale" | "changed" | "unknown">("ready");
  const lifetime = new AbortController();
  const { signal: abort } = lifetime;
  const inspection = () => inspectOutfit(items());
  const disabled = () => busy() || confirm() || saveState() === "unknown";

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

  async function choose(part: Category, cursor: string | null = null) {
    if (disabled()) return;
    if (!cursor) itemPage.set(null);
    category.set(part);
    busy.set(true);
    error.set("");
    try {
      const result = await withOwner(props.api, props.owner, abort, () =>
        props.api.list(cursor, abort, part),
      );
      abort.throwIfAborted();
      const previous = cursor ? (itemPage()?.items ?? []) : [];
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

  function toggle(item: ItemPage["items"][number]) {
    if (disabled()) return;
    if (items().some(({ id }) => item.id === id)) {
      items.update((all) => all.filter(({ id }) => id !== item.id));
      return;
    }
    const limit = outfitLimits[item.category];
    if (limit !== undefined && inspection().counts[item.category] >= limit) {
      error.set(`${categoryLabels[item.category]}最多选 ${limit} 件，请先移除一件`);
      return;
    }
    if (items().length >= 40) {
      error.set("一套穿搭最多 40 件单品");
      return;
    }
    error.set("");
    items.update((all) => [...all, { ...item, cleared: false }]);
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
      const jpeg = await renderPhoto(file, 0, false);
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

  function close() {
    if (busy()) return;
    const dirty =
      name() !== (original?.name ?? "") ||
      !sameItems(items(), original?.items ?? []) ||
      imageId() !== (original?.imageId ?? null) ||
      photo() !== null;
    if (dirty) confirm.set(true);
    else props.onCancel();
  }

  async function verifyRevision() {
    const before = source();
    if (!before || disabled()) return;
    busy.set(true);
    error.set("");
    try {
      const current = await withOwner(props.api, props.owner, abort, () =>
        props.api.outfit(before.id, abort),
      );
      abort.throwIfAborted();
      if (
        current.name !== before.name ||
        current.imageId !== before.imageId ||
        !sameItems(current.items, before.items)
      ) {
        saveState.set("changed");
        error.set("另一处已修改这套穿搭。当前输入仍在，请返回详情查看最新版本");
        return;
      }
      const currentItems = new Map(current.items.map((item) => [item.id, item]));
      items.update((all) => all.map((item) => currentItems.get(item.id) ?? item));
      source.set(current);
      saveState.set("ready");
    } catch (cause) {
      showError(cause, "无法核对最新版本，请重试");
    } finally {
      busy.set(false);
    }
  }

  async function save() {
    if (disabled() || saveState() !== "ready") return;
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
      const result = await withOwner(props.api, props.owner, abort, async () => {
        const current = source();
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
        const revision = current?.revision ?? (await props.api.bootstrap(abort)).revision;
        abort.throwIfAborted();
        submitted = true;
        return props.api.saveOutfit(
          current?.id ?? null,
          revision,
          { ...input.data, imageId: asset },
          abort,
        );
      });
      abort.throwIfAborted();
      props.onSaved(result.id);
    } catch (cause) {
      if (abort.aborted) return;
      if (submitted && cause instanceof ApiError && cause.status === 409) {
        const pending = photo();
        if (pending?.ready) photo.set({ ...pending, ready: undefined });
        if (source()) {
          saveState.set("stale");
          error.set("衣橱已有更新。修改内容已保留，请先核对版本");
        } else error.set("衣橱已有更新。当前输入已保留，可以重试保存");
      } else if (submitted && (!(cause instanceof ApiError) || cause.status >= 500)) {
        saveState.set("unknown");
        error.set("保存结果未知。请返回穿搭查看，避免重复提交");
      } else showError(cause, "保存未完成，当前输入已保留，可以重试");
    } finally {
      busy.set(false);
    }
  }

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
      <OutfitMembers
        items={items()}
        onRemove={(id) => {
          error.set("");
          items.update((all) => all.filter((item) => item.id !== id));
        }}
        disabled={disabled()}
      />
      <Text role={headerRole} class="font-semibold">
        选择衣物
      </Text>
      <View class="flex-row flex-wrap gap-2">
        <Each of={categories} key={(part) => part}>
          {(part) => (
            <Action
              label={categoryLabels[part()]}
              selected={category() === part()}
              primary={category() === part()}
              disabled={disabled()}
              onPress={() => choose(part())}
            />
          )}
        </Each>
      </View>
      {itemPage()?.items.length === 0 ? <Text>此部位暂无在用衣物</Text> : null}
      <Each of={itemPage()?.items} key={(item) => item.id}>
        {(item) => {
          const selected = () => items().some(({ id }) => id === item().id);
          return (
            <Action
              label={selected() ? `已选 ${item().name}` : `添加 ${item().name}`}
              selected={selected()}
              primary={selected()}
              disabled={disabled()}
              onPress={() => toggle(item())}
            />
          );
        }}
      </Each>
      {itemPage()?.nextCursor ? (
        <Action
          label="加载更多衣物"
          disabled={disabled()}
          onPress={() => {
            const part = category();
            if (part) void choose(part, itemPage()?.nextCursor);
          }}
        />
      ) : null}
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
          owner={props.owner}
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
        {photo() || imageId() ? (
          <Action label="移除效果图" onPress={() => setPhoto(null)} disabled={disabled()} />
        ) : null}
      </View>
      {error() ? (
        <Text role="alert" class="text-[#9A332D]">
          {error()}
        </Text>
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
            disabled={disabled() || saveState() !== "ready"}
            onPress={save}
            primary
          />
          <Action label="返回" onPress={close} disabled={busy()} />
        </View>
      )}
    </View>
  );
}
