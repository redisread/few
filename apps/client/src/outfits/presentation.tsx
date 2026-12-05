import { categories, categoryLabels } from "@palette/api/garment-types";
import type { OutfitItem } from "@palette/api/outfit-contracts";
import { missingPartsText, type OutfitStatus } from "@palette/domain/outfit-rules";
import { effect, Image, signal, Text, untracked, View } from "nsh";
import type { Client } from "../api.ts";
import { isAccountError, withOwner } from "../owner.ts";
import { Action } from "../ui.tsx";

export type Detail = Awaited<ReturnType<Client["outfit"]>>;
export type OwnerProps = {
  api: Client;
  owner: string;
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
}) {
  return (
    <View class="gap-1">
      <Text class="font-semibold text-[#234547]">{statusLabels[props.status]}</Text>
      {props.status === "invalid" ? <Text>包含已清理衣物</Text> : null}
      {props.missingGroups.length ? <Text>{missingPartsText(props.missingGroups)}</Text> : null}
    </View>
  );
}

export function OutfitMembers(props: {
  items: OutfitItem[];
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
          <View class="gap-2 rounded-xl bg-[#F0F1E9] p-3">
            <Text class="font-semibold">{categoryLabels[category()]}</Text>
            <Each
              of={props.items.filter((item) => item.category === category())}
              key={(item) => item.id}
            >
              {(item) => (
                <View class="gap-1">
                  <Text>{item().cleared ? `${item().name} · 已清理` : item().name}</Text>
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

export function OutfitImage(props: OwnerProps & { id: string; label: string }) {
  const url = signal("");
  const unavailable = signal(false);
  effect(() => {
    const id = props.id;
    const owner = props.owner;
    const controller = new AbortController();
    const { signal } = controller;
    let source: string | undefined;
    untracked(() => {
      url.set("");
      unavailable.set(false);
      void withOwner(props.api, owner, signal, () => props.api.image(id, signal))
        .then((blob) => {
          signal.throwIfAborted();
          source = URL.createObjectURL(blob);
          url.set(source);
        })
        .catch((cause) => {
          if (signal.aborted) return;
          if (isAccountError(cause)) props.onAccountChange();
          else unavailable.set(true);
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
          class="h-56 w-full"
          style={{ objectFit: "contain" }}
        />
      ) : unavailable() ? (
        <Text>无法读取图片</Text>
      ) : null}
    </View>
  );
}
