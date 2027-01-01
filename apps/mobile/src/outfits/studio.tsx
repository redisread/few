import { type Category, categoryLabels } from "@few/api/garment-types";
import { effect, Scroll, signal, Text, View } from "nsh";
import type { Client } from "../api.ts";
import { Action, Feedback, Field } from "../ui.tsx";
import { type Detail, OutfitImage, type OwnerProps } from "./presentation.tsx";

type Item = Awaited<ReturnType<Client["list"]>>["items"][number];
type Track = "top" | "bottom" | "shoes";

const tracks: Array<{ id: Track; label: string; categories: Category[] }> = [
  { id: "top", label: "上装 / 外套", categories: ["top"] },
  { id: "bottom", label: "下装", categories: ["bottom"] },
  { id: "shoes", label: "鞋履", categories: ["shoes"] },
];

function supportedTrack(category: Category): Track | null {
  return tracks.find((track) => track.categories.includes(category))?.id ?? null;
}

export function OutfitStudio(
  props: OwnerProps & {
    outfit?: Detail | null;
    onDone: (id: string) => void;
    onBack: () => void;
    onAdvancedEdit?: (outfit: Detail | null) => void;
  },
) {
  const original = props.outfit ?? null;
  const items = signal<Item[]>([]);
  const selected = signal<Partial<Record<Track, Item>>>({});
  const name = signal(original?.name ?? "");
  const revision = signal<number | null>(original?.revision ?? null);
  const mode = signal<"rails" | "closet">("rails");
  const busy = signal(false);
  const error = signal("");
  const loaded = signal(false);
  const preservedItemIds = (original?.items ?? [])
    .filter((item) => !supportedTrack(item.category))
    .map((item) => item.id);

  effect(() => {
    const controller = new AbortController();
    void props.api
      .list(null, controller.signal, { limit: 60 })
      .then((result) => {
        if (controller.signal.aborted) return;
        const supported = result.items.filter((item) => supportedTrack(item.category));
        const existingTrackItems = (original?.items ?? []).filter((item) =>
          supportedTrack(item.category),
        ) as unknown as Item[];
        const byId = new Map(supported.map((item) => [item.id, item]));
        for (const item of existingTrackItems) {
          if (!byId.has(item.id)) byId.set(item.id, item);
        }
        const merged = Array.from(byId.values());
        items.set(merged);
        if (original === null) revision.set(result.revision);
        const initial: Partial<Record<Track, Item>> = {};
        for (const track of tracks) {
          const fromOutfit = original
            ? existingTrackItems.find((item) => track.categories.includes(item.category))
            : undefined;
          initial[track.id] = original
            ? fromOutfit
            : merged.find((item) => track.categories.includes(item.category));
        }
        selected.set(initial);
        loaded.set(true);
      })
      .catch((cause) => {
        if (!controller.signal.aborted) {
          error.set(cause instanceof Error ? cause.message : "读取衣橱失败");
        }
      });
    return () => controller.abort();
  });

  const itemsFor = (track: (typeof tracks)[number]) =>
    items().filter((item) => track.categories.includes(item.category));
  const selectedItems = () => tracks.map((track) => selected()[track.id]).filter(Boolean) as Item[];

  function choose(track: Track, item: Item) {
    selected.set({ ...selected(), [track]: item });
  }

  function chooseItem(item: Item) {
    const track = supportedTrack(item.category);
    if (track) choose(track, item);
  }

  function shuffle() {
    const next = { ...selected() };
    for (const track of tracks) {
      const choices = itemsFor(track);
      if (choices.length) next[track.id] = choices[Math.floor(Math.random() * choices.length)];
    }
    selected.set(next);
  }

  async function save() {
    const itemIds = [...selectedItems().map((item) => item.id), ...preservedItemIds];
    if (!itemIds.length) {
      error.set("至少选择一件衣物");
      return;
    }
    busy.set(true);
    error.set("");
    const abort = new AbortController();
    try {
      const expectedRevision = revision() ?? (await props.api.bootstrap(abort.signal)).revision;
      const saved = await props.api.saveOutfit(
        original?.id ?? null,
        expectedRevision,
        {
          name: name().trim() || "纸娃娃搭配",
          itemIds,
          imageId: original?.imageId ?? null,
        },
        abort.signal,
      );
      props.onDone(saved.id);
    } catch (cause) {
      error.set(cause instanceof Error ? cause.message : "保存搭配失败，请重试");
    } finally {
      busy.set(false);
    }
  }

  const ItemImage = ({ item }: { item: Item }) =>
    item.imageId ? (
      <OutfitImage
        api={props.api}
        onAccountChange={props.onAccountChange}
        id={item.imageId}
        label={item.name}
        thumbnail
      />
    ) : (
      <View class="h-20 w-full items-center justify-center rounded-xl bg-[#edf3f8]">
        <Text class="text-xs">暂无图片</Text>
      </View>
    );

  return (
    <View class="gap-4">
      <View class="flex-row items-start justify-between gap-3">
        <View class="min-w-0">
          <Text class="text-2xl font-semibold">
            {original ? "编辑纸娃娃穿搭" : "纸娃娃穿搭组合台"}
          </Text>
          <Text class="text-sm text-[#687179]">选择三层衣物，左右滑动换一套组合</Text>
        </View>
        <View class="flex-row flex-wrap gap-2">
          <Action label="返回" onPress={props.onBack} />
          {props.onAdvancedEdit ? (
            <Action
              label="高级表单编辑"
              onPress={() => props.onAdvancedEdit?.(original)}
              disabled={busy()}
            />
          ) : null}
          <Action
            label={mode() === "rails" ? "衣橱速选" : "组合轨道"}
            onPress={() => mode.set(mode() === "rails" ? "closet" : "rails")}
          />
        </View>
      </View>
      <Field
        label="穿搭名称（留空默认「纸娃娃搭配」）"
        value={name()}
        onChange={name.set}
        limit={100}
        disabled={busy()}
      />
      {error() ? <Feedback variant="error">{error()}</Feedback> : null}
      {!loaded() ? <Text accessibilityLiveRegion="polite">正在读取衣橱…</Text> : null}
      {mode() === "rails" ? (
        <View class="gap-1">
          {tracks.map((track) => (
            <View class="h-24">
              <Scroll horizontal class="w-full" contentInset={{ left: 48, right: 48 }}>
                <View class="h-24 flex-row items-center gap-2 px-12">
                  {itemsFor(track).map((item) => (
                    <View
                      class={`w-20 shrink-0 items-center justify-center rounded-2xl p-0.5 ${selected()[track.id]?.id === item.id ? "scale-110 bg-[#ddf2ec]" : "opacity-45"}`}
                      onPress={() => choose(track.id, item)}
                    >
                      <ItemImage item={item} />
                    </View>
                  ))}
                </View>
              </Scroll>
            </View>
          ))}
        </View>
      ) : (
        <View class="flex-row items-stretch gap-2">
          <View class="w-2/5 items-center gap-2 rounded-2xl bg-[#f0f3f1] p-2">
            <Text class="text-sm font-semibold">试穿预览</Text>
            <View class="flex-1 items-center justify-center gap-1">
              {selectedItems().map((item) => (
                <View class="w-24 items-center">
                  <ItemImage item={item} />
                </View>
              ))}
            </View>
          </View>
          <Scroll class="w-3/5" contentInset={{ bottom: 16 }}>
            <View class="grid grid-cols-2 gap-2">
              {items().map((item) => (
                <View
                  class={`gap-1 rounded-xl p-1 ${selectedItems().some((selectedItem) => selectedItem.id === item.id) ? "bg-[#edf3f8] opacity-55" : "bg-white"}`}
                  onPress={() => chooseItem(item)}
                >
                  <ItemImage item={item} />
                  <Text class="px-1 text-xs">{item.name}</Text>
                  <Text class="px-1 text-[11px] text-[#687179]">
                    {categoryLabels[item.category]}
                  </Text>
                </View>
              ))}
            </View>
          </Scroll>
        </View>
      )}
      <View class="flex-row items-center gap-2 pb-4">
        <Action label="Shuffle 随机混搭" onPress={shuffle} disabled={busy() || !loaded()} />
        <Action
          label={busy() ? "保存中…" : original ? "保存修改" : "保存穿搭"}
          primary
          onPress={save}
          disabled={busy() || !loaded()}
        />
      </View>
    </View>
  );
}
