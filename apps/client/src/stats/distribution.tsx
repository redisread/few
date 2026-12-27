import type { CountGroup } from "@palette/api/stats";
import { signal, Text, View } from "nsh";
import { Action, headerRole } from "../ui.tsx";

function TableRow(props: { columns: readonly [string, string, string]; header?: boolean }) {
  return (
    <View role="row" class="flex-row gap-2">
      <Each of={props.columns}>
        {(column) => (
          <View role={props.header ? "columnheader" : "cell"} class="flex-1">
            <Text class={props.header ? "font-semibold text-[#1a1d1f]" : "text-[#1a1d1f]"}>
              {column()}
            </Text>
          </View>
        )}
      </Each>
    </View>
  );
}

function percent(count: number, total: number) {
  return total ? Math.round((count / total) * 100) : 0;
}

export function Distribution(props: {
  title: string;
  rows: CountGroup[];
  total: number;
  pending?: boolean;
  mode?: { table: () => boolean; setTable: (show: boolean) => void };
}) {
  const internalTable = signal(false);
  const table = () => props.mode?.table() ?? internalTable();
  function setTable(show: boolean) {
    if (props.mode) props.mode.setTable(show);
    else internalTable.set(show);
  }
  return (
    <View class="gap-3 rounded-[14px] border-2 border-[#1a1d1f] bg-white p-4">
      <View class="flex-row flex-wrap items-center justify-between gap-2">
        <Text role={headerRole} class="text-lg font-semibold text-[#1a1d1f]">
          {props.title}
        </Text>
        {props.rows.length ? (
          <View class="flex-row gap-2">
            <Action
              label="图表"
              accessibilityLabel={`${props.title}图表`}
              selected={!table()}
              primary={!table()}
              onPress={() => setTable(false)}
            />
            <Action
              label="表格"
              accessibilityLabel={`${props.title}表格`}
              selected={table()}
              primary={table()}
              onPress={() => setTable(true)}
            />
          </View>
        ) : null}
      </View>
      {props.pending ? null : !props.rows.length ? (
        <Text class="text-[#454d52]">暂无数据</Text>
      ) : table() ? (
        <View role="table" accessibilityLabel={props.title} class="gap-2">
          <TableRow columns={["分类", "数量", "占比"]} header />
          <Each of={props.rows} key={(row) => row.id}>
            {(row) => (
              <TableRow
                columns={[row().name, `${row().count} 件`, `${percent(row().count, props.total)}%`]}
              />
            )}
          </Each>
        </View>
      ) : (
        <View class="gap-2">
          <Each of={props.rows} key={(row) => row.id}>
            {(row) => (
              <View class="gap-1">
                <View class="flex-row gap-2">
                  <Text class="min-w-0 flex-1 text-[#1a1d1f]">{row().name}</Text>
                  <Text class="shrink-0 text-[#454d52]">
                    {row().count} 件 · {percent(row().count, props.total)}%
                  </Text>
                </View>
                <View class="h-2 overflow-hidden rounded-full bg-[#f0f3f1]">
                  <View
                    class="h-full rounded-full bg-[#128a76]"
                    style={{ width: `${Math.min(100, percent(row().count, props.total))}%` }}
                  />
                </View>
              </View>
            )}
          </Each>
        </View>
      )}
    </View>
  );
}
