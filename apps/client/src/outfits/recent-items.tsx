import { type Category, categories, categoryLabels } from "@palette/api/garment-types";
import { effect, Scroll, signal, Text, untracked, View } from "nsh";
import { isAccountError } from "../owner.ts";
import { Action, headerRole } from "../ui.tsx";
import type { ItemPage } from "./picker.tsx";
import { OutfitImage, type OwnerProps } from "./presentation.tsx";

type RecentItem = ItemPage["items"][number];

function RecentItemCard(
  props: OwnerProps & {
    item: RecentItem;
    selected: boolean;
    disabled: boolean;
    onPress: () => void;
  },
) {
  const focused = signal(false);
  return (
    <View
      role="button"
      accessibilityLabel={`选用 ${props.item.name}`}
      accessibilityState={{ pressed: props.selected, disabled: props.disabled }}
      onPress={() => {
        if (!props.disabled) props.onPress();
      }}
      onFocus={() => focused.set(true)}
      onBlur={() => focused.set(false)}
      class="w-24 shrink-0 gap-1 rounded-lg border-2 p-1"
      style={{
        borderColor: focused() ? "#11817B" : props.selected ? "#234547" : "#CBCBC1",
        backgroundColor: props.selected ? "#DDEDE4" : "#FFFEF9",
      }}
    >
      <View class="h-14 justify-center rounded-md bg-[#F0F1E9]">
        {props.item.imageId ? (
          <OutfitImage
            api={props.api}
            onAccountChange={props.onAccountChange}
            id={props.item.imageId}
            label={`${props.item.name}缩略图`}
            thumbnail
          />
        ) : (
          <Text class="text-center text-xs">{categoryLabels[props.item.category]}</Text>
        )}
      </View>
      <Text class="text-xs" style={{ numberOfLines: 2, textOverflow: "ellipsis-middle" }}>
        {props.item.name}
      </Text>
      {props.selected ? <Text class="text-xs font-semibold text-[#234C39]">已选</Text> : null}
    </View>
  );
}

export function RecentOutfitItems(
  props: OwnerProps & {
    selected: ReadonlySet<string>;
    disabled: boolean;
    refresh: number;
    replacementReview: readonly Category[];
    onSelect: (item: RecentItem, observedRevision: number) => string | undefined;
  },
) {
  const category = signal<Category>("top");
  const page = signal<ItemPage | null>(null);
  const failed = signal(false);
  const selectionError = signal("");
  let read: AbortController | undefined;

  async function load(part: Category) {
    read?.abort();
    read = new AbortController();
    const { signal } = read;
    category.set(part);
    page.set(null);
    failed.set(false);
    selectionError.set("");
    try {
      const result = await props.api.list(null, signal, { category: part, limit: 12 });
      signal.throwIfAborted();
      page.set(result);
    } catch (cause) {
      if (signal.aborted) return;
      if (isAccountError(cause)) props.onAccountChange();
      else failed.set(true);
    }
  }

  effect(() => {
    props.refresh;
    untracked(() => void load(category()));
    return () => read?.abort();
  });

  return (
    <View class="gap-2">
      <Text role={headerRole} class="font-semibold">
        最近衣物
      </Text>
      <View class="flex-row flex-wrap gap-2">
        <Each of={categories} key={(part) => part}>
          {(part) => (
            <Action
              label={categoryLabels[part()]}
              accessibilityLabel={`最近${categoryLabels[part()]}`}
              selected={category() === part()}
              primary={category() === part()}
              disabled={props.disabled}
              onPress={() => {
                if (category() !== part()) void load(part());
              }}
            />
          )}
        </Each>
      </View>
      {props.replacementReview.length ? (
        <Text role="alert" class="text-[#9A332D]">
          快捷替换衣物已换部位或不可用，请重新选择
          {props.replacementReview.map((part) => categoryLabels[part]).join("、")}。
        </Text>
      ) : null}
      {selectionError() ? (
        <Text role="alert" class="text-[#9A332D]">
          {selectionError()}
        </Text>
      ) : null}
      {page()?.items.length ? (
        <Scroll horizontal style={{ width: "100%", height: 116 }}>
          <View class="flex-row gap-2">
            <Each of={page()?.items} key={(item) => item.id}>
              {(item) => (
                <RecentItemCard
                  api={props.api}
                  onAccountChange={props.onAccountChange}
                  item={item()}
                  selected={props.selected.has(item().id)}
                  disabled={props.disabled}
                  onPress={() => {
                    const snapshot = page();
                    if (snapshot)
                      selectionError.set(props.onSelect(item(), snapshot.revision) ?? "");
                  }}
                />
              )}
            </Each>
          </View>
        </Scroll>
      ) : failed() ? (
        <View class="gap-2">
          <Text accessibilityLiveRegion="polite">无法读取最近衣物</Text>
          <Action label="重试最近衣物" disabled={props.disabled} onPress={() => load(category())} />
        </View>
      ) : (
        <Text accessibilityLiveRegion="polite">
          {page() ? "还没有这个部位的在用衣物" : "正在读取最近衣物…"}
        </Text>
      )}
    </View>
  );
}
