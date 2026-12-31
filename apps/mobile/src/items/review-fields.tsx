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
  itemSceneName,
} from "./edit-review.ts";
import type { ItemScene } from "./scenes.ts";

export function ItemFacts(props: {
  fields: ItemEditFields;
  scenes: ItemScene[];
  scenesLoading: boolean;
  onRetryScenes: () => void;
}) {
  const filled = () =>
    itemFieldKeys.filter(
      (key) => key !== "name" && itemFieldValue(props.fields, key, props.scenes),
    );

  return (
    <View class="flex-row flex-wrap gap-2">
      <Each of={filled()} key={(field) => field}>
        {(field) => (
          <View class="min-w-[46%] flex-1 gap-1 rounded-lg bg-[#f0f3f1] p-3">
            <Text class="font-semibold">{itemFieldLabels[field()]}</Text>
            {field() === "sceneIds" ? (
              <Each of={props.fields.sceneIds} key={(id) => id}>
                {(id, index) => <Text>{itemSceneName(id(), index(), props.scenes)}</Text>}
              </Each>
            ) : (
              <Text>{itemFieldValue(props.fields, field(), props.scenes)}</Text>
            )}
          </View>
        )}
      </Each>
      {props.fields.sceneIds.some((id) => !props.scenes.some((scene) => scene.id === id)) ? (
        <Action
          label={props.scenesLoading ? "请稍候…" : "重新读取场景"}
          disabled={props.scenesLoading}
          onPress={props.onRetryScenes}
        />
      ) : null}
    </View>
  );
}

type ReviewPhoto = { id: string; url?: string };

function PhotoOrder(props: { label: string; photos: ReviewPhoto[] }) {
  return (
    <View class="gap-2">
      <Text class="font-semibold">
        {props.label} {props.photos.length} 张
      </Text>
      <Each of={props.photos} key={(photo) => photo.id}>
        {(photo, index) => (
          <View class="gap-1">
            <Text>{index() === 0 ? "主图" : `图片 ${index() + 1}`}</Text>
            {photo().url ? (
              <Image
                role="image"
                src={photo().url ?? ""}
                accessibilityLabel={`${props.label}图片 ${index() + 1}`}
                class="h-32 w-full"
                style={{ objectFit: "contain" }}
              />
            ) : (
              <Text>暂无预览</Text>
            )}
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
  scenes: ItemScene[];
  choices: FieldChoices;
  onChoose: (field: ItemField, choice: ConflictChoice) => void;
  sceneNamesMissing: boolean;
  scenesLoading: boolean;
  retryScenes: () => void;
  photo?: {
    latest: ReviewPhoto[];
    draft: ReviewPhoto[];
    conflict: boolean;
    choice?: ConflictChoice;
    onChoose: (choice: ConflictChoice) => void;
  };
  canApply: boolean;
  onApply: () => void;
  onCancel: () => void;
}) {
  return (
    <View class="gap-4 rounded-[14px] border-2 border-[#1a1d1f] bg-white p-4">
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
      {props.sceneNamesMissing ? (
        <View class="gap-2">
          {props.scenesLoading ? (
            <Text accessibilityLiveRegion="polite">请稍候…</Text>
          ) : (
            <>
              <Text role="alert">请重新读取场景名称后核对。</Text>
              <Action label="重新读取场景" onPress={props.retryScenes} />
            </>
          )}
        </View>
      ) : null}
      {props.photo ? (
        <View class="gap-2">
          <Text role={headerRole} class="font-semibold">
            图片
          </Text>
          <PhotoOrder label="本地草稿" photos={props.photo.draft} />
          <PhotoOrder label="另一端" photos={props.photo.latest} />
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
      <Action label="返回编辑" onPress={props.onCancel} />
    </View>
  );
}
