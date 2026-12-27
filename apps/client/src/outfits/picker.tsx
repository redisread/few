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
import { signal, Text, View } from "nsh";
import type { Client } from "../api.ts";
import { Action, headerRole } from "../ui.tsx";

export type ItemPage = Awaited<ReturnType<Client["list"]>>;
type Season = (typeof seasons)[number];

export type SelectionFilters = {
  category: Category | null;
  type?: GarmentTypeId;
  seasons: Season[];
  scene?: string;
};

export function OutfitPicker(props: {
  filters: SelectionFilters;
  page: ItemPage | null;
  scenes: Scene[] | null;
  selected: ReadonlySet<string>;
  disabled: boolean;
  onChange: (filters: SelectionFilters, cursor?: string) => void;
  onScenes: () => void;
  onSelect: (item: ItemPage["items"][number]) => void;
}) {
  const showFilters = signal(false);
  const types = () => garmentTypes.filter((entry) => entry.category === props.filters.category);
  const sceneName = () => props.scenes?.find(({ id }) => id === props.filters.scene)?.name;

  function chooseSeason(season: Season) {
    const selected = props.filters.seasons;
    props.onChange({
      ...props.filters,
      seasons: selected.includes(season)
        ? selected.filter((value) => value !== season)
        : [...selected, season],
    });
  }

  return (
    <View class="gap-3">
      <Text role={headerRole} class="font-semibold">
        选择衣物
      </Text>
      <View class="flex-row flex-wrap gap-2">
        <Each of={categories} key={(part) => part}>
          {(part) => (
            <Action
              label={categoryLabels[part()]}
              selected={props.filters.category === part()}
              primary={props.filters.category === part()}
              disabled={props.disabled}
              onPress={() =>
                props.onChange({
                  ...props.filters,
                  category: part(),
                  type: props.filters.category === part() ? props.filters.type : undefined,
                })
              }
            />
          )}
        </Each>
      </View>
      {props.filters.category ? (
        <Action
          label="选衣筛选"
          selected={showFilters()}
          onPress={() => showFilters.update((open) => !open)}
          disabled={props.disabled}
        />
      ) : null}
      {props.filters.category && showFilters() ? (
        <View class="gap-3 rounded-[10px] border-2 border-[#1a1d1f] bg-[#f0f3f1] p-3">
          <Text class="font-semibold">类型</Text>
          <View class="flex-row flex-wrap gap-2">
            <Action
              label="全部类型"
              selected={!props.filters.type}
              primary={!props.filters.type}
              onPress={() => props.onChange({ ...props.filters, type: undefined })}
              disabled={props.disabled}
            />
            <Each of={types()} key={(type) => type.id}>
              {(type) => (
                <Action
                  label={type().name}
                  selected={props.filters.type === type().id}
                  primary={props.filters.type === type().id}
                  onPress={() => props.onChange({ ...props.filters, type: type().id })}
                  disabled={props.disabled}
                />
              )}
            </Each>
          </View>
          <Text class="font-semibold">季节</Text>
          <View class="flex-row flex-wrap gap-2">
            <Each of={seasons} key={(season) => season}>
              {(season) => (
                <Action
                  label={seasonLabels[season()]}
                  selected={props.filters.seasons.includes(season())}
                  primary={props.filters.seasons.includes(season())}
                  onPress={() => chooseSeason(season())}
                  disabled={props.disabled}
                />
              )}
            </Each>
            {props.filters.seasons.length ? (
              <Action
                label="清空季节"
                onPress={() => props.onChange({ ...props.filters, seasons: [] })}
                disabled={props.disabled}
              />
            ) : null}
          </View>
          <Text class="font-semibold">{sceneName() ? `场景 · ${sceneName()}` : "场景"}</Text>
          {props.scenes ? (
            <View class="flex-row flex-wrap gap-2">
              <Action
                label="全部场景"
                selected={!props.filters.scene}
                primary={!props.filters.scene}
                onPress={() => props.onChange({ ...props.filters, scene: undefined })}
                disabled={props.disabled}
              />
              <Each of={props.scenes} key={(scene) => scene.id}>
                {(scene) => (
                  <Action
                    label={scene().name}
                    selected={props.filters.scene === scene().id}
                    primary={props.filters.scene === scene().id}
                    onPress={() => props.onChange({ ...props.filters, scene: scene().id })}
                    disabled={props.disabled}
                  />
                )}
              </Each>
            </View>
          ) : (
            <Action label="读取场景" onPress={props.onScenes} disabled={props.disabled} />
          )}
        </View>
      ) : null}
      {props.page?.items.length === 0 ? <Text>暂无符合筛选的在用衣物</Text> : null}
      <Each of={props.page?.items} key={(item) => item.id}>
        {(item) => {
          const selected = () => props.selected.has(item().id);
          return (
            <Action
              label={selected() ? `已选 ${item().name}` : `添加 ${item().name}`}
              selected={selected()}
              primary={selected()}
              disabled={props.disabled}
              onPress={() => props.onSelect(item())}
            />
          );
        }}
      </Each>
      {props.page?.nextCursor ? (
        <Action
          label="加载更多"
          disabled={props.disabled}
          onPress={() => props.onChange(props.filters, props.page?.nextCursor ?? undefined)}
        />
      ) : null}
    </View>
  );
}
