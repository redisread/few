import { categoryLabels } from "@palette/api/garment-types";
import type { TypeChangePlan, TypeResolution } from "@palette/api/type-changes";
import { inspectOutfit } from "@palette/domain/outfit-rules";
import { signal, Text, View } from "nsh";
import { OutfitStatusText } from "../outfits/presentation.tsx";
import { Action, headerRole } from "../ui.tsx";

export function TypeImpact(props: {
  plan: TypeChangePlan;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (resolutions: TypeResolution[]) => void;
}) {
  const selections = signal(
    Object.fromEntries(
      props.plan.outfits
        .filter((outfit) => outfit.conflicts.length)
        .map((outfit) => [outfit.id, outfit.items.map((item) => item.id)]),
    ),
  );
  const selected = (id: string) => selections()[id] ?? [];
  function status(outfit: TypeChangePlan["outfits"][number]) {
    const retained = outfit.conflicts.length
      ? outfit.items.filter((item) => selected(outfit.id).includes(item.id))
      : outfit.items;
    return inspectOutfit(retained);
  }

  const unresolved = () => props.plan.outfits.some((outfit) => status(outfit).conflicts.length);

  return (
    <View class="gap-4 rounded-2xl bg-[#FFFEF9] p-4">
      <Text role={headerRole} class="text-xl font-semibold">
        确认类型变更
      </Text>
      <Text>涉及 {props.plan.outfits.length} 套穿搭。移出组合的衣物会留在衣橱。</Text>
      <Each of={props.plan.outfits} key={(outfit) => outfit.id}>
        {(outfit) => (
          <View class="gap-2 rounded-xl border border-[#CBCBC1] p-3">
            <Text role={headerRole} class="font-semibold">
              {outfit().name}
            </Text>
            {outfit().deleted ? <Text>回收站中的穿搭</Text> : null}
            {outfit().conflicts.length ? (
              <Text>
                {outfit()
                  .conflicts.map((conflict) => `${conflict.label}最多保留 ${conflict.limit} 件`)
                  .join("，")}
              </Text>
            ) : (
              <Text>无数量冲突，保存后自动更新部位。</Text>
            )}
            <Each of={outfit().items} key={(item) => item.id}>
              {(item) =>
                outfit().conflicts.length ? (
                  <Action
                    label={`${selected(outfit().id).includes(item().id) ? "保留" : "移出"} ${item().name} · ${categoryLabels[item().category]}`}
                    selected={selected(outfit().id).includes(item().id)}
                    primary={selected(outfit().id).includes(item().id)}
                    disabled={props.busy}
                    onPress={() => {
                      const ids = selected(outfit().id);
                      const id = item().id;
                      selections.update((all) => ({
                        ...all,
                        [outfit().id]: ids.includes(id)
                          ? ids.filter((value) => value !== id)
                          : [...ids, id],
                      }));
                    }}
                  />
                ) : (
                  <Text>
                    {item().name} · {categoryLabels[item().category]}
                  </Text>
                )
              }
            </Each>
            {status(outfit()).conflicts.length ? (
              <Text>请选择要保留的单品。</Text>
            ) : (
              <View class="gap-1">
                <Text>修改后</Text>
                <OutfitStatusText
                  status={status(outfit()).status}
                  missingGroups={status(outfit()).missingGroups}
                />
              </View>
            )}
          </View>
        )}
      </Each>
      <Action label="返回编辑" disabled={props.busy} onPress={props.onCancel} />
      <Action
        label={props.busy ? "处理中…" : "确认类型变更并保存"}
        primary
        disabled={props.busy || unresolved()}
        onPress={() =>
          props.onConfirm(
            Object.entries(selections()).map(([outfitId, keepItemIds]) => ({
              outfitId,
              keepItemIds,
            })),
          )
        }
      />
    </View>
  );
}
