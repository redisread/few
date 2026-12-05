import { type ClearanceEntry, dispositionLabels, type HistoryPage } from "@palette/api/lifecycle";
import { effect, signal, Text, View } from "nsh";
import { isWeb } from "../platform.ts";
import { Action, headerRole } from "../ui.tsx";
import { observeWebEscape } from "../web-navigation.js";
import { LifecycleDialog } from "./dialog.tsx";
import { type ItemAction, ItemActionPanel } from "./item-action.tsx";
import { type LifecycleOwner, lifecycleRequest } from "./request.ts";

function ClearanceHistory(
  props: LifecycleOwner & {
    onBack: () => void;
    onOpen: (entry: ClearanceEntry) => void;
    scope: "current" | "all";
    onScopeChange: (scope: "current" | "all") => void;
    mutationPending: boolean;
  },
) {
  const scope = () => props.scope;
  const page = signal<HistoryPage<ClearanceEntry> | null>(null);
  const target = signal<{ id: string; clearanceId: string; action: ItemAction } | null>(null);
  const request = lifecycleRequest(props);

  function load(nextScope = scope(), cursor: string | null = null) {
    if (request.busy()) return;
    if (nextScope !== scope()) page.set(null);
    props.onScopeChange(nextScope);
    return request.run(
      async (abort) => {
        const result = await props.api.clearances(nextScope, cursor, abort);
        const prior = cursor && page();
        if (!prior) return result;
        const first = await props.api.clearances(nextScope, null, abort);
        if (prior.revision !== result.revision || first.revision !== result.revision) return first;
        return { ...result, entries: [...prior.entries, ...result.entries] };
      },
      page.set,
      "无法读取清理历史，请重试",
    );
  }
  request.start(() => void load());
  effect(() => {
    if (isWeb) {
      return observeWebEscape(() => {
        if (!target()) props.onBack();
      });
    }
  });

  function closeAction() {
    target.set(null);
    void load();
  }

  return (
    <View class="gap-3">
      <Each of={Array.of(target()).filter((value) => value !== null)}>
        {(value) => (
          <LifecycleDialog title="确认衣物操作" busy={props.mutationPending} onClose={closeAction}>
            <ItemActionPanel
              api={props.api}
              onAccountChange={props.onAccountChange}
              onMutation={props.onMutation}
              clearanceId={value().clearanceId}
              id={value().id}
              action={value().action}
              onBack={closeAction}
              onDone={closeAction}
            />
          </LifecycleDialog>
        )}
      </Each>
      {!target() ? (
        <View class="gap-3">
          <Action label="返回衣橱" onPress={props.onBack} />
          <Text role={headerRole} class="text-xl font-semibold">
            清理历史
          </Text>
          <View class="flex-row flex-wrap gap-2">
            <Action
              label="当前已清理"
              onPress={() => load("current")}
              selected={scope() === "current"}
              disabled={request.busy()}
            />
            <Action
              label="全部记录"
              onPress={() => load("all")}
              selected={scope() === "all"}
              disabled={request.busy()}
            />
          </View>
          {request.error() ? <Text role="alert">{request.error()}</Text> : null}
          {request.error() ? <Action label="重新读取" onPress={() => load()} /> : null}
          {request.busy() ? <Text accessibilityLiveRegion="polite">正在读取清理历史…</Text> : null}
          {page()?.entries.length === 0 ? (
            <Text>{scope() === "current" ? "暂无已清理衣物" : "暂无清理记录"}</Text>
          ) : null}
          <Each of={page()?.entries} key={(entry) => entry.id}>
            {(entry) => (
              <View class="gap-2 rounded-2xl bg-[#FFFEF9] p-4">
                {entry().restoredAt === null ? (
                  <Action
                    label={`查看 ${entry().name}`}
                    disabled={request.busy()}
                    onPress={() => props.onOpen(entry())}
                  />
                ) : (
                  <Text class="font-semibold">{entry().name}</Text>
                )}
                <Text>
                  {entry().clearedOn} · {dispositionLabels[entry().disposition]}
                </Text>
                {entry().reason ? <Text>{entry().reason}</Text> : null}
                {entry().restoredAt !== null ? (
                  <View class="gap-1">
                    <Text>
                      {entry().restoreSource === "trash_restore"
                        ? "已从回收站恢复为在用"
                        : "已恢复为在用"}
                    </Text>
                    <Text>{new Date(entry().restoredAt ?? 0).toLocaleString("zh-CN")}</Text>
                  </View>
                ) : (
                  <View class="flex-row flex-wrap gap-2">
                    <Action
                      label={`恢复 ${entry().name}`}
                      onPress={() =>
                        target.set({
                          id: entry().itemId,
                          clearanceId: entry().id,
                          action: "restore",
                        })
                      }
                      disabled={request.busy()}
                    />
                    <Action
                      label={`移入回收站 ${entry().name}`}
                      onPress={() =>
                        target.set({
                          id: entry().itemId,
                          clearanceId: entry().id,
                          action: "delete",
                        })
                      }
                      disabled={request.busy()}
                    />
                  </View>
                )}
              </View>
            )}
          </Each>
          {page()?.nextCursor ? (
            <Action
              label="加载更多清理记录"
              onPress={() => load(scope(), page()?.nextCursor)}
              disabled={request.busy()}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export function ClearanceHistoryScreen(props: Parameters<typeof ClearanceHistory>[0]) {
  return isWeb ? (
    <ClearanceHistory {...props} />
  ) : (
    <LifecycleDialog title="清理历史" busy={props.mutationPending} onClose={props.onBack}>
      <ClearanceHistory {...props} />
    </LifecycleDialog>
  );
}
