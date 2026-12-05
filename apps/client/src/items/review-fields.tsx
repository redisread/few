import type { Scene } from "@palette/api/item-contracts";
import { Image, Text, View } from "nsh";
import { Action, headerRole } from "../ui.tsx";
import type { ItemEditFields } from "./edit-input.ts";
import {
  type ConflictChoice,
  type FieldChoices,
  type ItemField,
  itemFieldKeys,
  itemFieldLabels,
  itemFieldValue,
} from "./edit-review.ts";

export function ItemFacts(props: { fields: ItemEditFields; scenes: Scene[] }) {
  const filled = () =>
    itemFieldKeys.filter(
      (key) => key !== "name" && itemFieldValue(props.fields, key, props.scenes),
    );

  return (
    <View class="gap-2">
      <Each of={filled()} key={(field) => field}>
        {(field) => (
          <View class="gap-1">
            <Text class="font-semibold">{itemFieldLabels[field()]}</Text>
            <Text>{itemFieldValue(props.fields, field(), props.scenes)}</Text>
          </View>
        )}
      </Each>
    </View>
  );
}

export function ReviewItemChanges(props: {
  draft: ItemEditFields;
  latest: ItemEditFields;
  changes: { field: ItemField; conflict: boolean }[];
  scenes: Scene[];
  choices: FieldChoices;
  onChoose: (field: ItemField, choice: ConflictChoice) => void;
  photo?: {
    latest: { id: string; url?: string }[];
    draftCount: number;
    conflict: boolean;
    choice?: ConflictChoice;
    onChoose: (choice: ConflictChoice) => void;
  };
  canApply: boolean;
  onApply: () => void;
  onCancel: () => void;
}) {
  return (
    <View class="gap-4 rounded-2xl bg-[#FFFEF9] p-4">
      <Text role={headerRole} class="text-xl font-semibold">
        核对另一端的修改
      </Text>
      <Text>仅一端修改的字段会保留。同一字段被两端改成不同值时，请选择要保留的值。</Text>
      <Each of={props.changes} key={(row) => row.field}>
        {(row) => {
          const label = itemFieldLabels[row().field];
          return (
            <View class="gap-2">
              <Text role={headerRole} class="font-semibold">
                {label}
              </Text>
              <Text>
                本地草稿：{itemFieldValue(props.draft, row().field, props.scenes) || "未填写"}
              </Text>
              <Text>
                另一端：{itemFieldValue(props.latest, row().field, props.scenes) || "未填写"}
              </Text>
              {row().conflict ? (
                <View class="flex-row flex-wrap gap-2">
                  <Action
                    label="保留草稿"
                    accessibilityLabel={`保留草稿的${label}`}
                    selected={props.choices[row().field] === "local"}
                    onPress={() => props.onChoose(row().field, "local")}
                  />
                  <Action
                    label="采用另一端"
                    accessibilityLabel={`采用另一端的${label}`}
                    selected={props.choices[row().field] === "remote"}
                    onPress={() => props.onChoose(row().field, "remote")}
                  />
                </View>
              ) : null}
            </View>
          );
        }}
      </Each>
      {props.photo ? (
        <View class="gap-2">
          <Text role={headerRole} class="font-semibold">
            图片
          </Text>
          <Text>
            本地草稿 {props.photo.draftCount} 张，另一端 {props.photo.latest.length} 张。
          </Text>
          <Each of={props.photo.latest} key={(photo) => photo.id}>
            {(photo, index) =>
              photo().url ? (
                <Image
                  role="image"
                  src={photo().url ?? ""}
                  accessibilityLabel={`另一端图片 ${index() + 1}`}
                  class="h-32 w-full"
                  style={{ objectFit: "contain" }}
                />
              ) : (
                <Text>另一端图片 {index() + 1} 暂无预览。</Text>
              )
            }
          </Each>
          {props.photo.conflict ? (
            <View class="flex-row flex-wrap gap-2">
              <Action
                label="保留草稿图片"
                selected={props.photo.choice === "local"}
                onPress={() => props.photo?.onChoose("local")}
              />
              <Action
                label="采用另一端图片"
                selected={props.photo.choice === "remote"}
                onPress={() => props.photo?.onChoose("remote")}
              />
            </View>
          ) : null}
        </View>
      ) : null}
      <Action label="确认并继续编辑" primary disabled={!props.canApply} onPress={props.onApply} />
      <Action label="返回草稿" onPress={props.onCancel} />
    </View>
  );
}
