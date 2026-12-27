import type { RestoreResult } from "@palette/api/lifecycle";
import { signal, Text, View } from "nsh";
import type { RestoreKind } from "../api.ts";
import { Action, headerRole } from "../ui.tsx";
import { type LifecycleOwner, lifecycleRequest } from "./request.ts";

export type RestoreTarget =
  | { kind: "batch"; id: string }
  | { kind: Exclude<RestoreKind, "batch">; id: string; revision: number };

export function RestorePanel(
  props: LifecycleOwner & { target: RestoreTarget; onClose: () => void },
) {
  const plan = signal<RestoreResult | null>(null);
  const done = signal(false);
  const needsReselect = signal(false);
  const request = lifecycleRequest(props);
  const { kind, id } = props.target;
  function preview() {
    return request.run(
      (abort) => props.api.restorePreview(kind, id, abort),
      (result) => {
        if (props.target.kind !== "batch" && result.revision !== props.target.revision) {
          needsReselect.set(true);
        } else {
          plan.set(result);
        }
      },
      "读取恢复计划失败，请重试",
    );
  }
  function submit() {
    const impact = plan();
    if (!impact || done()) return;
    void request.run(
      (abort) => props.api.restoreTrash(kind, id, impact.revision, abort),
      (result) => {
        plan.set(result);
        done.set(true);
      },
      "恢复结果未确认，请重试",
      () => plan.set(null),
    );
  }
  request.start(() => void preview());

  return (
    <View class="gap-3 rounded-[14px] border-2 border-[#1a1d1f] bg-white p-4">
      <Text role={headerRole} class="text-xl font-semibold">
        {done() ? "恢复结果" : "确认恢复内容"}
      </Text>
      <Text>衣物会恢复为在用。穿搭仍缺少已删除的衣物时，会留在回收站。</Text>
      {request.error() ? <Text role="alert">{request.error()}</Text> : null}
      {needsReselect() ? (
        <Text role="alert">回收站已发生变化，请重新选择要恢复的记录。</Text>
      ) : null}
      {request.busy() ? <Text accessibilityLiveRegion="polite">请稍候…</Text> : null}
      <Each of={Array.of(plan()).filter((row) => row !== null)}>
        {(row) => (
          <View class="gap-2">
            <Text class="font-semibold">
              {done() ? (row().blockedOutfits.length ? "部分恢复完成" : "恢复完成") : "本次可恢复"}
            </Text>
            <Text>
              {row().restoredItems.length} 件衣物 · {row().restoredOutfits.length} 套穿搭
            </Text>
            <Each of={row().restoredItems} key={(item) => item.id}>
              {(item) => <Text>{item().name}</Text>}
            </Each>
            <Each of={row().restoredOutfits} key={(outfit) => outfit.id}>
              {(outfit) => <Text>{outfit().name}</Text>}
            </Each>
            <Each of={row().blockedOutfits} key={(outfit) => outfit.id}>
              {(outfit) => (
                <View class="gap-1">
                  <Text>{outfit().name}</Text>
                  <Text>
                    请先恢复：
                    {outfit()
                      .dependencies.map((item) => item.name)
                      .join("、")}
                  </Text>
                </View>
              )}
            </Each>
            {!done() && (row().restoredItems.length || row().restoredOutfits.length) ? (
              <Action label="确认恢复" onPress={submit} disabled={request.busy()} primary />
            ) : null}
          </View>
        )}
      </Each>
      {!plan() && !request.busy() && !needsReselect() ? (
        <Action label="重新读取计划" onPress={preview} />
      ) : null}
      <Action
        label={done() ? "完成" : needsReselect() ? "返回回收站并刷新" : "取消"}
        onPress={props.onClose}
        disabled={request.busy()}
      />
    </View>
  );
}
