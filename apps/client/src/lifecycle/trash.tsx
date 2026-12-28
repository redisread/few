import type { TrashBatches } from "@palette/api/lifecycle";
import { signal, Text, View } from "nsh";
import { mergeCursorItems } from "../pagination.ts";
import { Action, headerRole } from "../ui.tsx";
import { LifecycleDialog } from "./dialog.tsx";
import { type LifecycleOwner, lifecycleRequest } from "./request.ts";
import { RestorePanel, type RestoreTarget } from "./restore.tsx";

export function Trash(
  props: LifecycleOwner & {
    onBack: () => void;
    mutationPending: boolean;
  },
) {
  const page = signal<TrashBatches | null>(null);
  const target = signal<RestoreTarget | null>(null);
  const request = lifecycleRequest(props);
  function load(cursor: string | null = null) {
    return request.run(
      async (abort) => {
        const result = await props.api.trashBatches(cursor, abort);
        const prior = cursor && page();
        if (!prior) return result;
        const batches = mergeCursorItems(
          prior.revision,
          result.revision,
          prior.batches,
          result.batches,
        );
        if (batches) return { ...result, batches };
        return props.api.trashBatches(null, abort);
      },
      page.set,
      "读取回收站失败，请重试",
    );
  }
  request.start(() => void load());
  function closeRestore() {
    target.set(null);
    void load();
  }

  return (
    <View class="gap-3">
      <Each of={Array.of(target()).filter((value) => value !== null)}>
        {(value) => (
          <LifecycleDialog title="确认恢复" busy={props.mutationPending} onClose={closeRestore}>
            <RestorePanel
              api={props.api}
              onAccountChange={props.onAccountChange}
              onMutation={props.onMutation}
              target={value()}
              onClose={closeRestore}
            />
          </LifecycleDialog>
        )}
      </Each>
      {!target() ? (
        <View class="gap-3">
          <Action label="返回我的" onPress={props.onBack} />
          <Text role={headerRole} class="text-xl font-semibold">
            回收站
          </Text>
          {page() ? (
            <Text>
              已删除衣物 {page()?.counts.items} 件 · 已删除穿搭 {page()?.counts.outfits} 套
            </Text>
          ) : null}
          {page()?.batches.length === 0 ? <Text>回收站为空</Text> : null}
          {request.error() ? <Text role="alert">{request.error()}</Text> : null}
          {request.error() ? <Action label="重新读取回收站" onPress={() => load()} /> : null}
          {request.busy() ? <Text accessibilityLiveRegion="polite">请稍候…</Text> : null}
          <Each of={page()?.batches} key={(batch) => batch.id}>
            {(batch) => (
              <View class="gap-3 rounded-[14px] border-2 border-[#1a1d1f] bg-white p-4">
                <Text class="font-semibold">
                  {new Date(batch().createdAt).toLocaleDateString("zh-CN")}
                </Text>
                <Each of={batch().entries} key={(entry) => entry.deletionId}>
                  {(entry) => (
                    <View class="gap-2">
                      <Text>
                        {entry().kind === "item" ? "衣物" : "穿搭"} · {entry().name}
                      </Text>
                      {entry().dependencies.length ? (
                        <Text>
                          请先恢复：
                          {entry()
                            .dependencies.map((item) => item.name)
                            .join("、")}
                        </Text>
                      ) : null}
                      <Action
                        label={`单项恢复 ${entry().name}`}
                        onPress={() => {
                          const revision = page()?.revision;
                          if (revision !== undefined) {
                            target.set({ kind: entry().kind, id: entry().id, revision });
                          }
                        }}
                        disabled={request.busy()}
                      />
                    </View>
                  )}
                </Each>
                {batch().entries[0]?.batchKind === "item_with_outfits" ? (
                  <Action
                    label="恢复本次删除"
                    onPress={() => target.set({ kind: "batch", id: batch().id })}
                    disabled={request.busy()}
                    primary
                  />
                ) : null}
              </View>
            )}
          </Each>
          {page()?.nextCursor ? (
            <Action
              label="加载更多"
              onPress={() => load(page()?.nextCursor)}
              disabled={request.busy()}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
