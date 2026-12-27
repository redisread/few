import {
  type Category,
  categories,
  categoryLabels,
  type GarmentTypeId,
  garmentTypes,
  seasonLabels,
  seasons,
} from "@palette/api/garment-types";
import type { Scene } from "@palette/api/item-contracts";
import { signal, Text, View, type ViewRef } from "nsh";
import { isWeb } from "../platform.ts";
import { Action, headerRole } from "../ui.tsx";

type Season = (typeof seasons)[number];

export type Filters = {
  category?: Category;
  type?: GarmentTypeId;
  seasons: Season[];
  scene?: string;
};

function FilterChoice(props: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Action
      label={props.selected ? `已选 ${props.label}` : props.label}
      accessibilityLabel={props.label}
      selected={props.selected}
      primary={props.selected}
      wrapLabel
      full={props.label.length > 20}
      onPress={props.onPress}
    />
  );
}

export function WardrobeFilters(props: {
  value: Filters;
  scenes: Scene[] | null;
  sceneError: string;
  disabled: boolean;
  canClear: boolean;
  onOpen: () => void;
  onApply: (value: Filters) => void;
  onClear: () => void;
}) {
  const open = signal(false);
  let trigger: ViewRef | undefined;

  function close() {
    open.set(false);
    if (isWeb) trigger?.focus();
  }
  const draft = signal<Filters>({ seasons: [] });
  const types = () =>
    garmentTypes.filter((type) => {
      const category = draft().category;
      return !category || type.category === category;
    });

  function chooseSeason(value: Season) {
    draft.update((previous) => ({
      ...previous,
      seasons: seasons.filter((season) =>
        season === value ? !previous.seasons.includes(value) : previous.seasons.includes(season),
      ),
    }));
  }

  return (
    <>
      <Action
        label="筛选"
        disabled={props.disabled}
        expanded={open()}
        viewRef={(view) => {
          trigger = view;
        }}
        onPress={() => {
          if (open()) {
            close();
          } else {
            draft.set(props.value);
            open.set(true);
            props.onOpen();
          }
        }}
      />
      {props.canClear ? (
        <Action
          label="清除筛选"
          disabled={props.disabled}
          onPress={() => {
            close();
            props.onClear();
          }}
        />
      ) : null}
      {open() ? (
        <View class="w-full gap-3 rounded-[10px] border-2 border-[#1a1d1f] bg-white p-3">
          <Text role={headerRole}>筛选衣物</Text>
          <Text>大类</Text>
          <View class="flex-row flex-wrap gap-2">
            <FilterChoice
              label="全部大类"
              selected={!draft().category}
              onPress={() =>
                draft.update((previous) => ({ ...previous, category: undefined, type: undefined }))
              }
            />
            <Each of={categories} key={(category) => category}>
              {(category) => (
                <FilterChoice
                  label={categoryLabels[category()]}
                  selected={draft().category === category()}
                  onPress={() =>
                    draft.update((previous) => ({
                      ...previous,
                      category: previous.category === category() ? undefined : category(),
                      type: undefined,
                    }))
                  }
                />
              )}
            </Each>
          </View>
          <Text>类型</Text>
          <View class="flex-row flex-wrap gap-2">
            <FilterChoice
              label="全部类型"
              selected={!draft().type}
              onPress={() => draft.update((previous) => ({ ...previous, type: undefined }))}
            />
            <Each of={types()} key={(type) => type.id}>
              {(type) => (
                <FilterChoice
                  label={
                    !draft().category && type().name === "其他"
                      ? `${categoryLabels[type().category]} · ${type().name}`
                      : type().name
                  }
                  selected={draft().type === type().id}
                  onPress={() =>
                    draft.update((previous) => ({
                      ...previous,
                      type: previous.type === type().id ? undefined : type().id,
                    }))
                  }
                />
              )}
            </Each>
          </View>
          <Text>季节（可多选）</Text>
          <View class="flex-row flex-wrap gap-2">
            <FilterChoice
              label="不限季节"
              selected={!draft().seasons.length}
              onPress={() => draft.update((previous) => ({ ...previous, seasons: [] }))}
            />
            <Each of={seasons} key={(season) => season}>
              {(season) => (
                <FilterChoice
                  label={seasonLabels[season()]}
                  selected={draft().seasons.includes(season())}
                  onPress={() => chooseSeason(season())}
                />
              )}
            </Each>
          </View>
          <Text>场景</Text>
          <View class="flex-row flex-wrap gap-2">
            <FilterChoice
              label="全部场景"
              selected={!draft().scene}
              onPress={() => draft.update((previous) => ({ ...previous, scene: undefined }))}
            />
            <Each of={props.scenes ?? []} key={(scene) => scene.id}>
              {(scene) => (
                <FilterChoice
                  label={scene().name}
                  selected={draft().scene === scene().id}
                  onPress={() =>
                    draft.update((previous) => ({
                      ...previous,
                      scene: previous.scene === scene().id ? undefined : scene().id,
                    }))
                  }
                />
              )}
            </Each>
          </View>
          {props.sceneError ? (
            <>
              <Text accessibilityLiveRegion="polite">{props.sceneError}</Text>
              <Action label="重新读取场景" onPress={props.onOpen} />
            </>
          ) : props.scenes === null ? (
            <Text accessibilityLiveRegion="polite">请稍候…</Text>
          ) : null}
          <View class="flex-row flex-wrap gap-2">
            <Action label="重置筛选" onPress={() => draft.set({ seasons: [] })} />
            <Action label="取消筛选" onPress={close} />
            <Action
              label="应用筛选"
              primary
              disabled={props.disabled}
              onPress={() => {
                props.onApply(draft());
                close();
              }}
            />
          </View>
        </View>
      ) : null}
    </>
  );
}
