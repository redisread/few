import {
  categories,
  categoryLabels,
  garmentTypes,
  seasonLabels,
  seasons,
} from "@palette/api/garment-types";
import { dispositionLabels, dispositions } from "@palette/api/lifecycle";
import { type StatsQuery, statsQuerySchema, type WardrobeStats } from "@palette/api/stats";
import { effect, signal, Text, untracked, View } from "nsh";
import { observeWebAddress } from "../account-route.ts";
import { ApiError, type Client } from "../api.ts";
import {
  type Navigation,
  parseStatsLocation,
  setStatsLocation,
  statsLocation,
} from "../navigation.ts";
import { isAccountError } from "../owner.ts";
import { Action, Feedback, Field, headerRole, Surface } from "../ui.tsx";
import { Distribution } from "./distribution.tsx";

const presets = [
  { label: "全部", days: 0 },
  { label: "近30天", days: 30 },
  { label: "近90天", days: 90 },
] as const;

const invalidRange = "请检查清理起止日期，开始日期不能晚于结束日期。";

function rangeStart(days: number) {
  const date = new Date();
  date.setDate(date.getDate() - days + 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function valueRows(value: WardrobeStats | null) {
  return value ? [value] : [];
}

function metrics(data: WardrobeStats) {
  return [
    { label: "在用衣物", value: `${data.current.count} 件` },
    { label: "穿搭总数", value: `${data.outfits.total} 套` },
    { label: "收藏穿搭", value: `${data.outfits.favorite} 套` },
    { label: "已清理", value: `${data.totalClearances} 件` },
  ];
}

function WardrobeSummary(props: { data: WardrobeStats; onAddItem: () => void }) {
  const data = () => props.data;
  const totalPrice = () => data().current.totalPriceFen;
  const priceCoverage = () => data().current.priceCoverage;
  return (
    <>
      <View class="flex-row flex-wrap gap-2">
        <Each of={metrics(data())} key={(metric) => metric.label}>
          {(metric) => (
            <Surface class="min-w-28 flex-1 gap-1 p-3">
              <Text class="text-[#526161]">{metric().label}</Text>
              <Text class="text-xl font-semibold text-[#263032]">{metric().value}</Text>
            </Surface>
          )}
        </Each>
      </View>
      {!data().current.count ? (
        <View class="gap-2">
          <Text>暂无在用衣物。</Text>
          <Action label="去添加衣物" onPress={props.onAddItem} />
        </View>
      ) : null}
      <Distribution
        title="大类构成"
        rows={
          data().current.count
            ? categories.map((category) => ({
                id: category,
                name: categoryLabels[category],
                count: data()
                  .current.byType.filter(
                    (row) => garmentTypes.find((type) => type.id === row.id)?.category === category,
                  )
                  .reduce((sum, row) => sum + row.count, 0),
              }))
            : []
        }
        total={data().current.count}
      />
      <Distribution
        title="类型数量 Top 8"
        rows={data()
          .current.byType.filter((row) => row.count > 0)
          .sort((a, b) => b.count - a.count)
          .slice(0, 8)}
        total={data().current.count}
      />
      <Distribution
        title="季节分布"
        rows={data().current.bySeason.map((row) => {
          const season = seasons.find((value) => value === row.id);
          return { ...row, name: season ? seasonLabels[season] : row.name };
        })}
        total={data().current.count}
      />
      <Distribution title="场景分布" rows={data().current.byScene} total={data().current.count} />
      <Text class="text-sm text-[#526161]">季节与场景支持多选，各项数量相加可能超过衣物总数。</Text>
      <View class="gap-2 rounded-[14px] border-2 border-[#1a1d1f] bg-white p-4">
        <Text role={headerRole} class="text-lg font-semibold">
          价格统计
        </Text>
        <Text>
          {totalPrice() === null
            ? "暂无已填价格"
            : `已录入价格总额 ¥${((totalPrice() ?? 0) / 100).toFixed(2)}`}
        </Text>
        <Text>
          {priceCoverage() === null
            ? "暂无覆盖率"
            : `价格填写覆盖率 ${Math.round((priceCoverage() ?? 0) * 100)}%`}
        </Text>
        <Text>
          {data().current.pricedCount} / {data().current.count} 件已填写
        </Text>
        <Text class="text-sm text-[#526161]">
          {data().current.count - data().current.pricedCount} 件未填写价格，不计为 0 元。
        </Text>
      </View>
    </>
  );
}

export function Stats(props: {
  api: Client;
  navigation: Navigation;
  onAccountChange: () => void;
  onAddItem: (filter: StatsQuery) => void;
  initialFilter: StatsQuery;
}) {
  const result = signal<WardrobeStats | null>(null);
  const query = signal<StatsQuery>({});
  const from = signal("");
  const to = signal("");
  const busy = signal(false);
  const error = signal("");
  const dateError = signal("");
  const custom = signal(false);
  const clearanceTypeTable = signal(false);
  const clearanceDispositionTable = signal(false);
  const clearances = () => result()?.clearances;
  const clearancesPending = () => busy() || error() !== "";
  let activeRequest: AbortController | undefined;

  async function load(filter: StatsQuery) {
    activeRequest?.abort();
    activeRequest = new AbortController();
    const abort = activeRequest.signal;
    busy.set(true);
    error.set("");
    try {
      const data = await props.api.stats(abort, filter);
      abort.throwIfAborted();
      result.set(data);
    } catch (cause) {
      if (abort.aborted) return;
      if (isAccountError(cause)) props.onAccountChange();
      else error.set(cause instanceof ApiError ? cause.message : "读取统计失败，请重试");
    } finally {
      if (!abort.aborted) busy.set(false);
    }
  }

  function apply(filter: StatsQuery, updateAddress: boolean) {
    const changed = filter.from !== query().from || filter.to !== query().to;
    const needsAddress = changed || !activeRequest;
    query.set(filter);
    from.set(filter.from ?? "");
    to.set(filter.to ?? "");
    dateError.set("");
    if (updateAddress && needsAddress) setStatsLocation(filter);
    if (changed || !activeRequest || error()) void load(filter);
  }

  function restoreFilter(filter: StatsQuery) {
    apply(filter, false);
    if (
      filter.to ||
      (filter.from && !presets.some(({ days }) => days && rangeStart(days) === filter.from))
    ) {
      custom.set(true);
    }
  }

  function readLocation(address: URLSearchParams) {
    const parsed = parseStatsLocation(address);
    if (parsed.success) {
      restoreFilter(parsed.data);
    } else {
      activeRequest?.abort();
      activeRequest = undefined;
      result.set(null);
      busy.set(false);
      error.set("");
      from.set(address.get("from") ?? "");
      to.set(address.get("to") ?? "");
      dateError.set(invalidRange);
      custom.set(true);
    }
  }

  function presetSelected(days: number) {
    return !query().to && query().from === (days ? rangeStart(days) : undefined);
  }

  function submit() {
    const parsed = statsQuerySchema.safeParse({
      from: from().trim() || undefined,
      to: to().trim() || undefined,
    });
    if (parsed.success) {
      apply(parsed.data, true);
    } else dateError.set(invalidRange);
  }

  effect(() => {
    untracked(() => {
      const address = statsLocation();
      if (address) readLocation(address);
      else restoreFilter(props.initialFilter);
    });
    const off = observeWebAddress(() => {
      const address = statsLocation();
      if (address) readLocation(address);
      else props.navigation.followAddress();
    });
    return () => {
      off();
      activeRequest?.abort();
    };
  });

  return (
    <>
      <Text role={headerRole} class="text-2xl font-semibold text-[#263032]">
        衣橱统计
      </Text>
      {!result() && busy() ? <Text accessibilityLiveRegion="polite">正在读取统计…</Text> : null}
      <Each of={valueRows(result())} key={() => "overview"}>
        {(data) => <WardrobeSummary data={data()} onAddItem={() => props.onAddItem(query())} />}
      </Each>
      <View class="gap-3">
        <Text role={headerRole} class="text-xl font-semibold">
          清理回顾
        </Text>
        <Text class="text-[#526161]">统计当前已清理且未删除的衣物，恢复后会退出此统计。</Text>
        <View class="flex-row flex-wrap gap-2">
          <Each of={presets} key={(preset) => preset.days}>
            {(preset) => (
              <Action
                label={preset().label}
                selected={presetSelected(preset().days)}
                primary={presetSelected(preset().days)}
                onPress={() =>
                  apply(preset().days ? { from: rangeStart(preset().days) } : {}, true)
                }
              />
            )}
          </Each>
        </View>
        <Action
          label="自定义清理日期"
          selected={custom()}
          onPress={() => custom.update((value) => !value)}
        />
        {custom() ? (
          <View class="gap-3">
            <Field
              label="清理开始日期（YYYY-MM-DD）"
              value={from()}
              onChange={from.set}
              limit={10}
            />
            <Field label="清理结束日期（YYYY-MM-DD）" value={to()} onChange={to.set} limit={10} />
            <Action label="筛选清理日期" onPress={submit} />
          </View>
        ) : null}
        {dateError() ? <Feedback variant="error">{dateError()}</Feedback> : null}
        {error() ? (
          <View class="gap-2">
            <Feedback variant="error">{error()}</Feedback>
            <Action label="重试统计" onPress={() => load(query())} />
          </View>
        ) : null}
        {result() && busy() ? <Text accessibilityLiveRegion="polite">请稍候…</Text> : null}
        {clearances() ? (
          <View class="gap-3">
            {!clearancesPending() ? (
              <Text accessibilityLiveRegion="polite">范围内已清理 {clearances()?.count} 件</Text>
            ) : null}
            <Distribution
              title="清理类型"
              mode={{ table: clearanceTypeTable, setTable: clearanceTypeTable.set }}
              rows={clearances()?.byType ?? []}
              total={clearances()?.count ?? 0}
              pending={clearancesPending()}
            />
            <Distribution
              title="清理去向"
              mode={{ table: clearanceDispositionTable, setTable: clearanceDispositionTable.set }}
              rows={
                clearances()?.byDisposition.map((row) => {
                  const disposition = dispositions.find((value) => value === row.id);
                  return { ...row, name: disposition ? dispositionLabels[disposition] : row.name };
                }) ?? []
              }
              total={clearances()?.count ?? 0}
              pending={clearancesPending()}
            />
          </View>
        ) : null}
      </View>
      <Each of={valueRows(result())} key={() => "outfits"}>
        {(data) => (
          <View class="gap-3 rounded-[14px] border-2 border-[#1a1d1f] bg-white p-4">
            <Text role={headerRole} class="text-lg font-semibold">
              穿搭概览
            </Text>
            <View class="flex-row flex-wrap gap-3">
              <Text>有效 {data().outfits.valid} 套</Text>
              <Text>失效 {data().outfits.invalid} 套</Text>
              <Text>草稿 {data().outfits.draft} 套</Text>
              <Text>收藏 {data().outfits.favorite} 套</Text>
            </View>
            <Text class="text-sm text-[#526161]">收藏包含失效穿搭，已删除内容不计入。</Text>
          </View>
        )}
      </Each>
    </>
  );
}
