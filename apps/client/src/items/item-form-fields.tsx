import {
  categoryLabels,
  type GarmentTypeId,
  garmentTypes,
  seasonLabels,
  seasons,
} from "@palette/api/garment-types";
import { effect, signal, Text, View, type ViewRef } from "nsh";
import { ColorSwatch, Combobox, type ComboboxRef } from "nsh/base";
import { DateField } from "../date-field.tsx";
import { Action, Field, headerRole } from "../ui.tsx";
import type { ItemEditFields, ItemField, ItemFieldErrors } from "./edit-input.ts";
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

const typeAliases: Partial<Record<GarmentTypeId, string[]>> = {
  top_tshirt: ["t-shirt", "tee", "tshirt"],
  top_shirt: ["button-up", "blouse"],
  top_sweatshirt: ["hoodie"],
  top_sweater: ["knit", "jumper"],
  top_outerwear: ["jacket", "coat"],
  bottom_trousers: ["pants"],
  bottom_skirt: ["skirt"],
  onepiece_jumpsuit: ["romper"],
  shoes_sneakers: ["trainers"],
  shoes_casual: ["loafers"],
  underwear_underpants: ["briefs"],
  underwear_underwear: ["bra"],
  accessory_bag: ["handbag"],
  accessory_hat: ["cap"],
  accessory_jewelry: ["jewellery"],
};

const typeItems = garmentTypes.map((entry) => ({
  value: entry.id,
  title: entry.name,
  group: categoryLabels[entry.category],
  keywords: [entry.id, entry.id.replaceAll("_", " "), ...(typeAliases[entry.id] ?? [])],
}));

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
  let typeCombobox: ComboboxRef | undefined;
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
      if (field === "typeId") typeCombobox?.focus();
      else ref?.focus();
      const reveal = typeCombobox?.node.reveal.bind(typeCombobox.node);
      const targetReveal = field === "typeId" ? reveal : ref?.reveal.bind(ref);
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
  const customColorVisible = () =>
    customColorOpen() || Boolean(errors().colorHex) || props.firstError?.() === "colorHex";

  return (
    <View class="gap-4">
      <Field
        label="衣物名称"
        testID="palette-input-item-name"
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
        <Combobox
          ref={(ref) => {
            typeCombobox = ref;
            fieldRefs.set("typeId", ref.node);
          }}
          testID="palette-input-item-type"
          inputTestID="palette-input-item-type-search"
          accessibilityLabel="衣物类型"
          accessibilityState={{ invalid: Boolean(typeError()) }}
          items={typeItems}
          value={props.fields.typeId ? [props.fields.typeId] : []}
          placeholder="选择衣物类型"
          disabled={props.disabled}
          presentation="popover"
          popupClass="rounded-[10px] border-2 border-[#1a1d1f] bg-[#fafbf9] p-2 shadow-[4px_4px_0_#1a1d1f]"
          listClass="max-h-[55vh] overflow-y-auto"
          groupClass="px-2 pb-1 pt-2 text-sm font-semibold text-[#454d52]"
          itemClass="min-h-11 rounded-[6px] px-3 py-2 text-[#1a1d1f] focus:bg-[#e5ece8] selected:bg-[#dbe7e0]"
          onChange={({ value }) =>
            change("typeId", (value[0] as GarmentTypeId | undefined) ?? null)
          }
        />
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
              class="h-11 w-11 rounded-full border-2 border-[#1a1d1f]"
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
                      testID={`palette-color-${entry()[1].slice(1)}`}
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
            testID="palette-input-color-hex"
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
          testID="palette-input-purchased-on"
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

function toggle<T>(values: T[], value: T) {
  return values.includes(value) ? values.filter((entry) => entry !== value) : [...values, value];
}
