import { categoryLabels, garmentTypes, seasonLabels, seasons } from "@palette/api/garment-types";
import { signal, Text, View } from "nsh";
import { DateField } from "../date-field.tsx";
import { Action, Field, headerRole } from "../ui.tsx";
import type { ItemEditFields } from "./edit-input.ts";
import { ItemSceneFields } from "./scene-fields.tsx";
import type { createItemScenes } from "./scenes.ts";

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
  scenes: ReturnType<typeof createItemScenes>;
  disabled: boolean;
}) {
  const choosingType = signal(false);
  const choosingColor = signal(false);
  function change<K extends keyof ItemEditFields>(key: K, value: ItemEditFields[K]) {
    props.onChange({ ...props.fields, [key]: value });
  }

  return (
    <View class="gap-4">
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
      <View class="gap-4 rounded-[10px] bg-[#f0f3f1] p-4">
        <Text role={headerRole} class="text-lg font-semibold">
          补充可选信息
        </Text>
        <Text role={headerRole} class="text-base font-semibold">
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
        <ItemSceneFields
          draft={props.scenes}
          selected={props.fields.sceneIds}
          disabled={props.disabled}
        />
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
        <DateField
          label="购入日期"
          testID="palette-input-purchased-on"
          value={props.fields.purchasedOn}
          clearable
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
          testID="palette-input-item-notes"
          value={props.fields.notes}
          limit={2000}
          disabled={props.disabled}
          multiline
          onChange={(value) => change("notes", value)}
        />
      </View>
    </View>
  );
}
