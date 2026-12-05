import { categoryLabels, garmentTypes, seasonLabels, seasons } from "@palette/api/garment-types";
import type { Scene } from "@palette/api/item-contracts";
import { signal, Text, View } from "nsh";
import { Action, Field, headerRole } from "../ui.tsx";
import type { ItemEditFields } from "./edit-input.ts";

const swatches = [
  ["白色", "#FFFFFF"],
  ["米色", "#E9DFC8"],
  ["灰色", "#929292"],
  ["黑色", "#252525"],
  ["蓝色", "#5F8DCB"],
  ["绿色", "#7D9D80"],
  ["红色", "#CF6765"],
  ["粉色", "#EBA8BC"],
  ["黄色", "#EACD69"],
  ["棕色", "#99745B"],
  ["紫色", "#AB94BF"],
] as const;

function toggle<T>(values: T[], value: T) {
  return values.includes(value) ? values.filter((entry) => entry !== value) : [...values, value];
}

export function EditItemFields(props: {
  fields: ItemEditFields;
  onChange: (fields: ItemEditFields) => void;
  scenes: Scene[] | null;
  scenesError: string;
  onRetryScenes: () => void;
  disabled: boolean;
}) {
  const choosingType = signal(false);
  const choosingColor = signal(false);
  function change<K extends keyof ItemEditFields>(key: K, value: ItemEditFields[K]) {
    props.onChange({ ...props.fields, [key]: value });
  }

  return (
    <View class="gap-4 rounded-2xl bg-[#FFFEF9] p-4">
      <Field
        label="衣物名称"
        value={props.fields.name}
        limit={100}
        disabled={props.disabled}
        onChange={(value) => change("name", value)}
      />
      <Action
        label={garmentTypes.find(({ id }) => id === props.fields.typeId)?.name ?? "衣物类型"}
        onPress={() => choosingType.update((value) => !value)}
        accessibilityLabel="选择衣物类型"
        disabled={props.disabled}
      />
      {choosingType() ? (
        <View class="flex-row flex-wrap gap-2">
          <Each of={garmentTypes} key={(entry) => entry.id}>
            {(entry) => (
              <Action
                label={`${categoryLabels[entry().category]} · ${entry().name}`}
                selected={props.fields.typeId === entry().id}
                disabled={props.disabled}
                onPress={() => {
                  change("typeId", entry().id);
                  choosingType.set(false);
                }}
              />
            )}
          </Each>
        </View>
      ) : null}
      <Text role={headerRole} class="text-lg font-semibold">
        季节
      </Text>
      <View class="flex-row flex-wrap gap-2">
        <Each of={seasons}>
          {(season) => (
            <Action
              label={seasonLabels[season()]}
              selected={props.fields.seasons.includes(season())}
              primary={props.fields.seasons.includes(season())}
              disabled={props.disabled}
              onPress={() => change("seasons", toggle(props.fields.seasons, season()))}
            />
          )}
        </Each>
      </View>
      <Text role={headerRole} class="text-lg font-semibold">
        场景
      </Text>
      {props.scenesError ? (
        <View class="gap-2">
          <Text role="alert">{props.scenesError}</Text>
          <Action label="重新读取场景" disabled={props.disabled} onPress={props.onRetryScenes} />
        </View>
      ) : !props.scenes ? (
        <Text accessibilityLiveRegion="polite">正在读取场景…</Text>
      ) : (
        <View class="flex-row flex-wrap gap-2">
          <Each of={props.scenes} key={(scene) => scene.id}>
            {(scene) => (
              <View style={{ maxWidth: "100%" }}>
                <Action
                  label={scene().name}
                  selected={props.fields.sceneIds.includes(scene().id)}
                  primary={props.fields.sceneIds.includes(scene().id)}
                  disabled={props.disabled}
                  onPress={() => change("sceneIds", toggle(props.fields.sceneIds, scene().id))}
                />
              </View>
            )}
          </Each>
        </View>
      )}
      <Field
        label="颜色名称"
        value={props.fields.colorName}
        limit={40}
        disabled={props.disabled}
        onChange={(value) => change("colorName", value)}
      />
      <Field
        label="颜色代码（#RRGGBB）"
        value={props.fields.colorHex}
        limit={7}
        disabled={props.disabled}
        onChange={(value) => change("colorHex", value)}
      />
      <Action
        label="选择颜色"
        disabled={props.disabled}
        onPress={() => choosingColor.update((value) => !value)}
      />
      {choosingColor() ? (
        <View class="flex-row flex-wrap gap-2">
          <Each of={swatches} key={(entry) => entry[1]}>
            {(entry) => (
              <Action
                label={entry()[0]}
                selected={props.fields.colorHex === entry()[1]}
                disabled={props.disabled}
                onPress={() => {
                  const [colorName, colorHex] = entry();
                  props.onChange({ ...props.fields, colorName, colorHex });
                  choosingColor.set(false);
                }}
              />
            )}
          </Each>
        </View>
      ) : null}
      <Field
        label="品牌"
        value={props.fields.brand}
        limit={100}
        disabled={props.disabled}
        onChange={(value) => change("brand", value)}
      />
      <Field
        label="购入日期（YYYY-MM-DD）"
        value={props.fields.purchasedOn}
        limit={10}
        disabled={props.disabled}
        onChange={(value) => change("purchasedOn", value)}
      />
      <Field
        label="购买价格（元）"
        value={props.fields.price}
        limit={17}
        disabled={props.disabled}
        onChange={(value) => change("price", value)}
      />
      <Field
        label="备注"
        value={props.fields.notes}
        limit={2000}
        disabled={props.disabled}
        multiline
        onChange={(value) => change("notes", value)}
      />
    </View>
  );
}
