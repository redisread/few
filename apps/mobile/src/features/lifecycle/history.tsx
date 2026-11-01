import { dispositionLabels } from "@palette/api/lifecycle";
import { clearancePageSchema, trashBatchesSchema, trashPageSchema } from "@palette/api/responses";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { Button } from "../../components/ui/button";
import { Card, Choice, LoadState, Page, ui } from "../../components/ui/layout";
import { cursorQuery, Pager } from "../../components/ui/pager";
import { useResource } from "../../data/use-resource";
import { PrivateImage } from "../wardrobe/private-image";
import { clearanceQuery } from "./clearance-query";
export function ClearanceHistory() {
  const params = useLocalSearchParams<{ itemId?: string }>();
  const itemId = typeof params.itemId === "string" ? params.itemId : undefined;
  return <ClearanceList key={itemId ?? "all"} itemId={itemId} />;
}
function ClearanceList({ itemId }: { itemId?: string }) {
  const [all, setAll] = useState(!!itemId);
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const r = useResource(
    `${clearanceQuery(all, itemId)}${cursorQuery(cursors)}`,
    clearancePageSchema,
  );
  return (
    <Page onRefresh={r.reload} refreshing={r.loading}>
      <View style={ui.row}>
        <Choice
          label="当前已清理"
          selected={!all}
          onPress={() => {
            setAll(false);
            setCursors([null]);
          }}
        />
        <Choice
          label="所有历史"
          selected={all}
          onPress={() => {
            setAll(true);
            setCursors([null]);
          }}
        />
      </View>
      <LoadState loading={r.loading} error={r.error} retry={r.reload} />
      {r.data?.entries.length === 0 && <Text style={ui.muted}>暂无清理记录。</Text>}
      {r.data?.entries.map((e) => (
        <Card key={e.id}>
          <PrivateImage id={e.imageId} name={e.name} height={160} />
          <Text style={ui.text}>{e.name}</Text>
          <Text style={ui.muted}>
            {e.clearedOn} · {dispositionLabels[e.disposition]} ·{" "}
            {e.restoredAt ? "已恢复" : "已清理"}
          </Text>
          <Text style={ui.muted}>{e.reason || "未填写原因"}</Text>
          {!e.restoredAt && (
            <Button
              label="查看与恢复"
              onPress={() =>
                router.push({ pathname: "/items/[id]/manage", params: { id: e.itemId } })
              }
            />
          )}
        </Card>
      ))}
      <Pager
        cursors={cursors}
        next={r.data?.nextCursor ?? null}
        onChange={setCursors}
        busy={r.loading}
      />
    </Page>
  );
}
function TrashBatches() {
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const r = useResource(`/api/trash/batches?limit=10${cursorQuery(cursors)}`, trashBatchesSchema);
  return (
    <Page onRefresh={r.reload} refreshing={r.loading}>
      <Text style={ui.muted}>衣物恢复后统一回到在用；不提供永久删除。</Text>
      <LoadState loading={r.loading} error={r.error} retry={r.reload} />
      {r.data && (
        <Text style={ui.text}>
          {r.data.counts.items} 件衣物 · {r.data.counts.outfits} 套穿搭
        </Text>
      )}
      {r.data?.batches.length === 0 && <Text style={ui.muted}>回收站为空。</Text>}
      {r.data?.batches.map((batch) => (
        <Card key={batch.id}>
          <Text style={ui.text}>{new Date(batch.createdAt).toLocaleString()} 的删除</Text>
          {batch.entries.map((e) => (
            <View key={e.deletionId} style={{ gap: 10 }}>
              <Text style={ui.text}>
                {e.kind === "item" ? "衣物" : "穿搭"} · {e.name}
              </Text>
              {e.dependencies.length > 0 && (
                <Text style={ui.muted}>
                  仍被删除的依赖：{e.dependencies.map((d) => d.name).join("、")}
                </Text>
              )}
              <Button
                label={`恢复${e.name}`}
                onPress={() =>
                  router.push({ pathname: "/restore", params: { kind: e.kind, id: e.id } })
                }
              />
            </View>
          ))}
          <Button
            label="恢复本次删除的衣物及穿搭"
            onPress={() =>
              router.push({ pathname: "/restore", params: { kind: "batch", id: batch.id } })
            }
          />
        </Card>
      ))}
      <Pager
        cursors={cursors}
        next={r.data?.nextCursor ?? null}
        onChange={setCursors}
        busy={r.loading}
      />
    </Page>
  );
}

function TrashEntries({ kind }: { kind: "item" | "outfit" }) {
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const r = useResource(`/api/trash?kind=${kind}&limit=20${cursorQuery(cursors)}`, trashPageSchema);
  return (
    <Page
      title={kind === "item" ? "已删除衣物" : "已删除穿搭"}
      onRefresh={r.reload}
      refreshing={r.loading}
    >
      <LoadState loading={r.loading} error={r.error} retry={r.reload} />
      {r.data?.entries.length === 0 && <Text style={ui.muted}>没有已删除的记录。</Text>}
      {r.data?.entries.map((e) => (
        <Card key={e.deletionId}>
          <PrivateImage id={e.imageId} name={e.name} height={150} />
          <Text style={ui.text}>{e.name}</Text>
          <Text style={ui.muted}>{new Date(e.createdAt).toLocaleString()} 删除</Text>
          <Button
            label={`恢复${e.name}`}
            onPress={() => router.push({ pathname: "/restore", params: { kind, id: e.id } })}
          />
          <Button
            label="预览并恢复同批次"
            onPress={() =>
              router.push({ pathname: "/restore", params: { kind: "batch", id: e.batchId } })
            }
          />
        </Card>
      ))}
      <Pager
        cursors={cursors}
        next={r.data?.nextCursor ?? null}
        onChange={setCursors}
        busy={r.loading}
      />
    </Page>
  );
}
export function Trash() {
  const [mode, setMode] = useState<"batch" | "item" | "outfit">("batch");
  return (
    <View style={{ flex: 1 }}>
      <View style={[ui.row, { padding: 16 }]}>
        <Choice label="删除批次" selected={mode === "batch"} onPress={() => setMode("batch")} />
        <Choice label="衣物" selected={mode === "item"} onPress={() => setMode("item")} />
        <Choice label="穿搭" selected={mode === "outfit"} onPress={() => setMode("outfit")} />
      </View>
      {mode === "batch" ? <TrashBatches /> : <TrashEntries key={mode} kind={mode} />}
    </View>
  );
}
