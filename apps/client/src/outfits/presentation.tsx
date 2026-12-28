import { categories, categoryLabels } from "@palette/api/garment-types";
import type { OutfitItem } from "@palette/api/outfit-contracts";
import { missingPartsText, type OutfitStatus } from "@palette/domain/outfit-rules";
import { effect, Image, signal, Text, untracked, View } from "nsh";
import type { Client } from "../api.ts";
import { isAccountError } from "../owner.ts";
import { Action, TextAction } from "../ui.tsx";

export type Detail = Awaited<ReturnType<Client["outfit"]>>;
export type OwnerProps = {
  api: Client;
  onAccountChange: () => void;
};

export const statusLabels: Record<OutfitStatus, string> = {
  valid: "有效",
  draft: "草稿",
  invalid: "失效",
};

export function OutfitStatusText(props: {
  status: OutfitStatus;
  missingGroups: Detail["missingGroups"];
  clearedNames?: string[];
}) {
  const tones = {
    valid: "bg-[#ddf2ec] text-[#234C39]",
    draft: "bg-[#f0f3f1] text-[#454d52]",
    invalid: "bg-[#fbe8e4] text-[#a43125]",
  };
  return (
    <View class="gap-1">
      <Text class={`self-start rounded-lg px-2 py-1 font-semibold ${tones[props.status]}`}>
        {statusLabels[props.status]}
      </Text>
      {props.status === "invalid" ? (
        <Text>
          {props.clearedNames?.length
            ? `已清理：${props.clearedNames.join("、")}`
            : "包含已清理衣物"}
        </Text>
      ) : null}
      {props.missingGroups.length ? <Text>{missingPartsText(props.missingGroups)}</Text> : null}
    </View>
  );
}

export function OutfitMembers(props: {
  items: OutfitItem[];
  unavailable?: string[];
  onRemove?: (id: string) => void;
  disabled?: boolean;
}) {
  const groups = () =>
    categories.filter((category) => props.items.some((item) => item.category === category));
  return (
    <View class="gap-3">
      {props.items.length === 0 ? <Text>尚未加入衣物</Text> : null}
      <Each of={groups()} key={(category) => category}>
        {(category) => (
          <View class="gap-2 rounded-[10px] border-2 border-[#1a1d1f] bg-[#f0f3f1] p-3">
            <Text class="font-semibold">{categoryLabels[category()]}</Text>
            <Each
              of={props.items.filter((item) => item.category === category())}
              key={(item) => item.id}
            >
              {(item) => (
                <View class="gap-1">
                  <Text>{item().cleared ? `${item().name} · 已清理` : item().name}</Text>
                  {props.unavailable?.includes(item().id) ? <Text>已不可选，请移除</Text> : null}
                  {props.onRemove ? (
                    <Action
                      label={`移除 ${item().name}`}
                      onPress={() => props.onRemove?.(item().id)}
                      disabled={props.disabled}
                    />
                  ) : null}
                </View>
              )}
            </Each>
          </View>
        )}
      </Each>
    </View>
  );
}

export function OutfitPreview(props: OwnerProps & { items: OutfitItem[]; compact?: boolean }) {
  const groups = () =>
    categories.flatMap((category) => {
      const members = props.items.filter((item) => item.category === category);
      const item = members.find((member) => member.imageId) ?? members[0];
      return item ? [{ category, item, extra: members.length - 1 }] : [];
    });
  const firstImage = () => groups().find(({ item }) => item.imageId)?.item.id;

  return (
    <View class="flex-row flex-wrap gap-2">
      <Each of={groups()} key={(group) => group.category}>
        {(group) => (
          <View class="w-24 gap-1 overflow-hidden rounded-lg border border-[#1a1d1f] bg-[#f0f3f1] p-1">
            {group().item.imageId && (!props.compact || firstImage() === group().item.id) ? (
              <OutfitImage
                api={props.api}
                onAccountChange={props.onAccountChange}
                id={group().item.imageId ?? ""}
                label={`${group().item.name}主图`}
                thumbnail
              />
            ) : null}
            <Text class="px-1 text-xs font-medium text-[#1a1d1f]">
              {categoryLabels[group().category]}
            </Text>
            {props.compact ? <Text class="px-1 text-xs">{group().item.name}</Text> : null}
            {group().extra ? <Text class="px-1 text-xs">另有 {group().extra} 件</Text> : null}
          </View>
        )}
      </Each>
    </View>
  );
}

export function OutfitImage(
  props: OwnerProps & { id: string; label: string; thumbnail?: boolean },
) {
  const url = signal("");
  const loading = signal(true);
  const unavailable = signal(false);
  const retry = signal(0);
  effect(() => {
    retry();
    const id = props.id;
    const controller = new AbortController();
    const { signal } = controller;
    let source: string | undefined;
    untracked(() => {
      url.set("");
      loading.set(true);
      unavailable.set(false);
      void props.api
        .image(id, signal)
        .then((blob) => {
          signal.throwIfAborted();
          source = URL.createObjectURL(blob);
          url.set(source);
        })
        .catch((cause) => {
          if (signal.aborted) return;
          if (isAccountError(cause)) props.onAccountChange();
          else unavailable.set(true);
        })
        .finally(() => {
          if (!signal.aborted) loading.set(false);
        });
    });
    return () => {
      controller.abort();
      if (source) URL.revokeObjectURL(source);
    };
  });
  return (
    <View>
      {url() ? (
        <Image
          role="image"
          accessibilityLabel={props.label}
          src={url()}
          class={props.thumbnail ? "h-14 w-full" : "h-56 w-full"}
          style={{ objectFit: "contain" }}
        />
      ) : loading() ? (
        <Text accessibilityLiveRegion="polite" class={props.thumbnail ? "text-xs" : undefined}>
          正在加载图片…
        </Text>
      ) : unavailable() ? (
        <View class="items-center gap-1">
          <Text class={props.thumbnail ? "text-xs" : undefined}>图片不可用</Text>
          <TextAction label="重试图片" onPress={() => retry.update((value) => value + 1)} />
        </View>
      ) : null}
    </View>
  );
}
