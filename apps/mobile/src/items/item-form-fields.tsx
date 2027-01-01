import { categoryIconKinds, garmentIconKinds } from "@few/api/garment-icons";
import {
  type Category,
  categories,
  categoryLabels,
  type GarmentTypeId,
  garmentTypes,
  seasonLabels,
  seasons,
} from "@few/api/garment-types";
import { effect, Image, signal, Text, View, type ViewRef } from "nsh";
import { ColorSwatch } from "nsh/base";
import { DateField } from "../date-field.tsx";
import { Action, Field, headerRole } from "../ui.tsx";
import type { ItemEditFields, ItemField, ItemFieldErrors } from "./edit-input.ts";
import { garmentIconSource } from "./garment-icon.ts";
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

function validHex(value: string) {
  return /^#[0-9a-f]{6}$/i.test(value);
}

export type ItemFormChange = (fields: ItemEditFields, changedField?: ItemField) => void;

export function ItemFormFields(props: {
  fields: ItemEditFields;
  onChange: ItemFormChange;
  scenes: ReturnType<typeof createItemScenes>;
  disabled: boolean;
  errors?: ItemFieldErrors;
  validationRequest?: () => number;
  firstError?: () => ItemField | null;
}) {
  const choosingColor = signal(false);
  const customColorOpen = signal(
    Boolean(props.fields.colorHex) &&
      (!validHex(props.fields.colorHex) ||
        !swatches.some(([, hex]) => hex === props.fields.colorHex)),
  );
  const fieldRefs = new Map<ItemField, ViewRef>();
  const expandedCategory = signal<Category | null>(
    props.fields.typeId
      ? (garmentTypes.find((entry) => entry.id === props.fields.typeId)?.category ?? null)
      : null,
  );
  const errors = () => props.errors ?? {};

  function change<K extends keyof ItemEditFields>(key: K, value: ItemEditFields[K]) {
    props.onChange({ ...props.fields, [key]: value }, key);
  }

  function inputRef(field: ItemField) {
    return (ref: ViewRef) => fieldRefs.set(field, ref);
  }

  effect(() => {
    const request = props.validationRequest?.();
    const field = props.firstError?.();
    if (!request || !field) return;
    setTimeout(() => {
      const ref = fieldRefs.get(field);
      ref?.focus();
      const targetReveal = ref?.reveal.bind(ref);
      targetReveal?.({ vertical: "nearest" });
      setTimeout(() => targetReveal?.({ vertical: "nearest" }), 50);
    }, 0);
  });

  effect(() => {
    if (errors().colorHex || props.firstError?.() === "colorHex") {
      customColorOpen.set(true);
    }
  });

  const typeError = () => errors().typeId;
  const selectedCategory = () =>
    props.fields.typeId
      ? (garmentTypes.find((entry) => entry.id === props.fields.typeId)?.category ?? null)
      : null;
  const customColorVisible = () =>
    customColorOpen() || Boolean(errors().colorHex) || props.firstError?.() === "colorHex";

  return (
    <View class="gap-4">
      <Field
        label="衣物名称"
        testID="few-input-item-name"
        required
        error={errors().name}
        inputRef={inputRef("name")}
        value={props.fields.name}
        limit={100}
        disabled={props.disabled}
        onChange={(value) => change("name", value)}
      />
      <View class="gap-2">
        <Text class="font-medium text-[#1a1d1f]">衣物类型 *</Text>
        <View class="grid grid-cols-3 gap-2 sm:grid-cols-6">
          <Each of={categories} key={(category) => category}>
            {(category) => {
              const expanded = () => expandedCategory() === category();
              const hasSelected = () => selectedCategory() === category();
              return (
                <Action
                  label={categoryLabels[category()]}
                  leading={
                    <Image
                      accessibilityLabel=""
                      class="h-7 w-7 active:scale-90"
                      src={garmentIconSource(
                        categoryIconKinds[category()],
                        hasSelected() ? "#ffffff" : "#1a1d1f",
                        hasSelected() ? "#b8eee2" : "#128a76",
                      )}
                    />
                  }
                  selected={expanded()}
                  primary={hasSelected()}
                  disabled={props.disabled}
                  onPress={() => expandedCategory.set(expanded() ? null : category())}
                />
              );
            }}
          </Each>
        </View>
        {expandedCategory() ? (
          <View class="rounded-[18px] border border-[#b8dbd2] bg-[#f0f3f1] p-3">
            <View class="flex-row flex-wrap gap-2">
              <Each
                of={garmentTypes.filter((entry) => entry.category === expandedCategory())}
                key={(entry) => entry.id}
              >
                {(entry) => {
                  const selected = () => props.fields.typeId === entry().id;
                  return (
                    <Action
                      label={entry().name}
                      leading={
                        <Image
                          accessibilityLabel=""
                          class="h-4 w-4 active:scale-90"
                          src={garmentIconSource(
                            garmentIconKinds[entry().id],
                            selected() ? "#ffffff" : "#454d52",
                            selected() ? "#b8eee2" : "#128a76",
                          )}
                        />
                      }
                      selected={selected()}
                      primary={selected()}
                      disabled={props.disabled}
                      onPress={() => {
                        change("typeId", entry().id as GarmentTypeId);
                        expandedCategory.set(entry().category);
                      }}
                    />
                  );
                }}
              </Each>
            </View>
          </View>
        ) : null}
        {typeError() ? (
          <Text role="alert" class="text-sm text-[#a43125]">
            {typeError()}
          </Text>
        ) : null}
      </View>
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
        {validHex(props.fields.colorHex) ? (
          <View class="flex-row items-center gap-3">
            <ColorSwatch
              color={props.fields.colorHex}
              accessibilityLabel={`当前颜色 ${props.fields.colorHex}`}
              class="h-11 w-11 rounded-full border border-[#d5dcd8]"
            />
            <Text class="text-sm text-[#454d52]">当前颜色 {props.fields.colorHex}</Text>
          </View>
        ) : null}
        <Action
          label="选择颜色"
          disabled={props.disabled}
          expanded={choosingColor()}
          onPress={() => choosingColor.update((value) => !value)}
        />
        {choosingColor() ? (
          <View class="grid grid-cols-4 gap-3">
            <Each of={swatches} key={(entry) => entry[1]}>
              {(entry) => {
                const selected = () => props.fields.colorHex === entry()[1];
                return (
                  <View
                    class="h-12 w-12 items-center justify-center rounded-full border-2"
                    style={{ borderColor: selected() ? "#1a1d1f" : "transparent" }}
                  >
                    <ColorSwatch
                      color={entry()[1]}
                      accessibilityLabel={entry()[0]}
                      accessibilityState={{ selected: selected(), disabled: props.disabled }}
                      testID={`few-color-${entry()[1].slice(1)}`}
                      disabled={props.disabled}
                      class="h-11 w-11 rounded-full"
                      onPress={() => {
                        const [colorName, colorHex] = entry();
                        props.onChange({ ...props.fields, colorName, colorHex }, "colorHex");
                        choosingColor.set(false);
                        customColorOpen.set(false);
                      }}
                    />
                  </View>
                );
              }}
            </Each>
          </View>
        ) : null}
        <Action
          label={customColorVisible() ? "收起自定义颜色" : "自定义颜色（十六进制）"}
          disabled={props.disabled}
          expanded={customColorVisible()}
          onPress={() => {
            if (errors().colorHex || props.firstError?.() === "colorHex") {
              const ref = fieldRefs.get("colorHex");
              ref?.focus();
              ref?.reveal({ vertical: "nearest" });
              return;
            }
            customColorOpen.update((value) => !value);
          }}
        />
        {customColorVisible() ? (
          <Field
            label="颜色代码（#RRGGBB）"
            testID="few-input-color-hex"
            error={errors().colorHex}
            inputRef={inputRef("colorHex")}
            value={props.fields.colorHex}
            limit={7}
            disabled={props.disabled}
            onChange={(value) => change("colorHex", value)}
          />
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
          testID="few-input-purchased-on"
          error={errors().purchasedOn}
          inputRef={inputRef("purchasedOn")}
          value={props.fields.purchasedOn}
          disabled={props.disabled}
          clearable
          onChange={(value) => change("purchasedOn", value)}
        />
        <Field
          label="购买价格（元）"
          error={errors().price}
          inputRef={inputRef("price")}
          value={props.fields.price}
          limit={17}
          disabled={props.disabled}
          onChange={(value) => change("price", value)}
        />
        <Field
          label="备注"
          testID="few-input-item-notes"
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

function toggle<T>(values: T[], value: T) {
  return values.includes(value) ? values.filter((entry) => entry !== value) : [...values, value];
}
