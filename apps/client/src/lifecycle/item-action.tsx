import {
  clearanceSchema,
  dispositionLabels,
  dispositions,
  type ItemImpact,
} from "@palette/api/lifecycle";
import { signal, Text, View } from "nsh";
import { Action, Field, headerRole } from "../ui.tsx";
import { type LifecycleOwner, lifecycleRequest } from "./request.ts";

export type ItemAction = "clear" | "restore" | "delete";
const headings = {
  clear: "清理这件衣物",
  restore: "恢复这件衣物",
  delete: "移入回收站",
};

function today() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export function ItemActionPanel(
  props: LifecycleOwner & {
    id: string;
    action: ItemAction;
    clearanceId?: string;
    onBack: () => void;
    onDone: () => void;
  },
) {
  const impact = signal<ItemImpact | null>(null);
  const date = signal(today());
  const disposition = signal<(typeof dispositions)[number]>("other");
  const reason = signal("");
  const invalid = signal("");
  const request = lifecycleRequest(props);

  function preview() {
    invalid.set("");
    return request.run(
      (abort) => props.api.itemImpact(props.id, abort),
      impact.set,
      "无法读取影响，请重试",
    );
  }
  function matchesClearance(plan: ItemImpact) {
    return !props.clearanceId || plan.clearance?.id === props.clearanceId;
  }

  function submit() {
    const plan = impact();
    if (!plan || request.busy() || !matchesClearance(plan)) return;
    void request.run(
      (abort) => {
        if (props.action === "delete") {
          return props.api.deleteItem(props.id, plan.revision, plan.outfits.length > 0, abort);
        }
        if (props.action === "restore") {
          return props.api.restoreClearance(props.id, plan.revision, abort);
        }
        const input = clearanceSchema.parse({
          revision: plan.revision,
          clearedOn: date(),
          disposition: disposition(),
          reason: reason(),
        });
        return props.api.clearItem(props.id, input, abort);
      },
      props.onDone,
      "操作结果未确认，请重新读取影响",
      () => impact.set(null),
    );
  }
  function confirmClear() {
    if (
      !clearanceSchema.safeParse({
        revision: impact()?.revision,
        clearedOn: date(),
        disposition: disposition(),
        reason: reason(),
      }).success
    ) {
      invalid.set("请按 YYYY-MM-DD 输入有效的清理日期，原因最多 1000 字。");
      return;
    }
    invalid.set("");
    submit();
  }

  request.start(() => void preview());

  return (
    <View class="gap-3 rounded-2xl bg-[#FFFEF9] p-4">
      <Text role={headerRole} class="text-xl font-semibold">
        {headings[props.action]}
      </Text>
      {request.error() || invalid() ? (
        <Text role="alert">{request.error() || invalid()}</Text>
      ) : null}
      {request.busy() ? <Text accessibilityLiveRegion="polite">正在处理…</Text> : null}
      <Each of={Array.of(impact()).filter((row) => row !== null)}>
        {(row) => (
          <View class="gap-3">
            <Text class="font-semibold">{row().item.name}</Text>
            {props.action === "delete" ? (
              <Text>这件衣物将移入回收站。其他衣物不受影响。</Text>
            ) : null}
            {props.action === "clear" ? (
              <Text>清理后从在用衣橱移出，保留清理记录，可到清理历史恢复。</Text>
            ) : null}
            {!matchesClearance(row()) ? (
              <Text role="alert">这条清理记录已发生变化，请返回清理历史重新选择。</Text>
            ) : null}
            {row().outfits.length ? (
              <Text>
                {props.action === "clear"
                  ? `关联 ${row().outfits.length} 套穿搭，清理后新增失效 ${row().outfits.filter((outfit) => outfit.status !== "invalid").length} 套。`
                  : props.action === "delete"
                    ? `以下 ${row().outfits.length} 套穿搭也会移入回收站`
                    : `以下 ${row().outfits.length} 套穿搭会重新判断状态`}
              </Text>
            ) : null}
            <Each of={row().outfits} key={(outfit) => outfit.id}>
              {(outfit) => <Text>{outfit().name}</Text>}
            </Each>
            {props.action === "clear" && row().clearance ? (
              <Text role="alert">这件衣物已经清理，可在清理历史中恢复。</Text>
            ) : null}
            {props.action === "restore" && !row().clearance ? (
              <Text role="alert">这件衣物已经恢复为在用。</Text>
            ) : null}
            {props.action === "clear" && !row().clearance ? (
              <View class="gap-3">
                <Field
                  label="清理日期（YYYY-MM-DD）"
                  value={date()}
                  onChange={date.set}
                  limit={10}
                  disabled={request.busy()}
                />
                <Text class="font-medium">清理去向</Text>
                <View class="flex-row flex-wrap gap-2">
                  {dispositions.map((value) => (
                    <Action
                      label={dispositionLabels[value]}
                      onPress={() => disposition.set(value)}
                      selected={disposition() === value}
                      disabled={request.busy()}
                    />
                  ))}
                </View>
                <Field
                  label="清理原因（选填）"
                  value={reason()}
                  onChange={reason.set}
                  limit={1000}
                  disabled={request.busy()}
                />
                <Action label="确认清理" onPress={confirmClear} disabled={request.busy()} primary />
              </View>
            ) : null}
            {props.action === "delete" && matchesClearance(row()) ? (
              <Action
                label={row().outfits.length ? "删除衣物及关联穿搭" : "仅删除这件衣物"}
                onPress={submit}
                disabled={request.busy()}
                primary
              />
            ) : null}
            {props.action === "restore" && row().clearance && matchesClearance(row()) ? (
              <Action label="恢复为在用" onPress={submit} disabled={request.busy()} primary />
            ) : null}
          </View>
        )}
      </Each>
      {!impact() && !request.busy() ? (
        <Action label="重新读取并确认影响" onPress={preview} />
      ) : null}
      <Action label="取消" onPress={props.onBack} disabled={request.busy()} />
    </View>
  );
}
