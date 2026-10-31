import { seasonLabels } from "@palette/api/garment-types";
import { dispositionLabels } from "@palette/api/lifecycle";
import { statsSchema } from "@palette/api/responses";
import { statsQuerySchema } from "@palette/api/stats";
import { useState } from "react";
import { Alert, Text, View } from "react-native";
import { Button } from "../../components/ui/button";
import { Card, Field, LoadState, Page, Section, ui } from "../../components/ui/layout";
import { useResource } from "../../data/use-resource";

function Groups({
  title,
  groups,
}: {
  title: string;
  groups: { id: string; name: string; count: number }[];
}) {
  const max = Math.max(1, ...groups.map((g) => g.count));
  return (
    <Card>
      <Text style={ui.text}>{title}</Text>
      {!groups.length && <Text style={ui.muted}>暂无数据</Text>}
      {groups.map((g) => (
        <View key={g.id} style={{ gap: 5 }}>
          <Text style={ui.muted}>
            {Object.entries({ ...seasonLabels, ...dispositionLabels }).find(
              ([key]) => key === g.name,
            )?.[1] ?? g.name}{" "}
            · {g.count}
          </Text>
          <View
            style={{
              height: 8,
              borderRadius: 4,
              backgroundColor: "#128a76",
              width: `${Math.max(2, (g.count / max) * 100)}%`,
            }}
          />
        </View>
      ))}
    </Card>
  );
}
export default function Stats() {
  const [datesOpen, setDatesOpen] = useState(false);
  const [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [query, setQuery] = useState("");
  const r = useResource(`/api/stats${query}`, statsSchema);
  const d = r.data;
  function apply() {
    const parsed = statsQuerySchema.safeParse({ from: from || undefined, to: to || undefined });
    if (!parsed.success) {
      setDatesOpen(true);
      Alert.alert("检查日期", parsed.error.issues[0]?.message);
      return;
    }
    const params = new URLSearchParams();
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    setQuery(params.size ? `?${params}` : "");
  }
  return (
    <Page onRefresh={r.reload} refreshing={r.loading}>
      <LoadState loading={r.loading} error={r.error} retry={r.reload} />
      {d && (
        <>
          <Card>
            <Text style={ui.muted}>在用衣物</Text>
            <Text style={[ui.title, { fontSize: 44, color: "#128a76" }]}>
              {d.current.count}
              <Text style={ui.text}> 件</Text>
            </Text>
            <Text style={ui.text}>
              已录入价格总额：
              {d.current.totalPriceFen === null
                ? "暂无价格"
                : `¥${(d.current.totalPriceFen / 100).toFixed(2)}`}
            </Text>
            <Text style={ui.muted}>
              已填价格 {d.current.pricedCount} 件 · 覆盖率{" "}
              {d.current.priceCoverage === null
                ? "—"
                : `${Math.round(d.current.priceCoverage * 100)}%`}
            </Text>
            <Text style={ui.muted}>缺少价格不按0元计算；在用不含已清理和回收站衣物。</Text>
          </Card>
          <Groups title="衣物类型" groups={d.current.byType} />
          <Groups title="适用季节" groups={d.current.bySeason} />
          <Groups title="使用场景" groups={d.current.byScene} />
          <Text style={ui.muted}>季节与场景可多选，各组数量可能重复计入。</Text>
          <Card>
            <Text style={ui.text}>穿搭 {d.outfits.total} 套</Text>
            <Text style={ui.muted}>
              有效 {d.outfits.valid} · 草稿 {d.outfits.draft} · 失效 {d.outfits.invalid} · 收藏{" "}
              {d.outfits.favorite}
            </Text>
          </Card>
          <Card>
            <Section
              title="筛选清理日期"
              expanded={datesOpen}
              onToggle={() => setDatesOpen((value) => !value)}
            >
              <Text style={ui.muted}>仅影响下方清理统计</Text>
              <Field
                label="开始日期（YYYY-MM-DD，可留空）"
                value={from}
                onChangeText={setFrom}
                maxLength={10}
              />
              <Field
                label="结束日期（YYYY-MM-DD，可留空）"
                value={to}
                onChangeText={setTo}
                maxLength={10}
              />
              <Button variant="primary" label="应用日期筛选" onPress={apply} />
            </Section>
            <Text style={ui.text}>范围内当前已清理 {d.clearances.count} 件</Text>
            <Text style={ui.muted}>
              当前已清理合计 {d.totalClearances} 件，不累计历次恢复事件。
            </Text>
          </Card>
          <Groups title="清理去向" groups={d.clearances.byDisposition} />
          <Groups title="清理衣物类型" groups={d.clearances.byType} />
          <Text style={ui.muted}>
            回收站：{d.trash.items} 件衣物，{d.trash.outfits} 套穿搭。
          </Text>
        </>
      )}
    </Page>
  );
}
