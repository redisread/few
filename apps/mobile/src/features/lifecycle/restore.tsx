import { restoreSchema } from "@palette/api/responses";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Text } from "react-native";
import type { z } from "zod";
import { Button } from "../../components/ui/button";
import { Card, LoadState, Page, ui } from "../../components/ui/layout";
import { useOperation } from "../../data/use-operation";
import { useResource } from "../../data/use-resource";
import { useWardrobeAccess } from "../wardrobe/access";
export default function Restore() {
  const { kind, id } = useLocalSearchParams<{ kind: string; id: string }>();
  const { api } = useWardrobeAccess();
  const r = useResource(
    `/api/trash/${encodeURIComponent(kind)}/${encodeURIComponent(id)}/preview`,
    restoreSchema,
  );
  const op = useOperation();
  const [result, setResult] = useState<z.infer<typeof restoreSchema> | null>(null);
  const data = result ?? r.data;
  return (
    <Page title={result ? "恢复结果" : "确认恢复"}>
      <LoadState loading={r.loading && !result} error={result ? "" : r.error} retry={r.reload} />
      {data && (
        <>
          <Card>
            <Text style={ui.text}>
              {result ? "已恢复" : "将恢复"}衣物：
              {data.restoredItems.map((x) => x.name).join("、") || "无"}
            </Text>
            <Text style={ui.text}>
              {result ? "已恢复" : "将恢复"}穿搭：
              {data.restoredOutfits.map((x) => x.name).join("、") || "无"}
            </Text>
            <Text style={ui.muted}>衣物恢复为在用，穿搭状态重新计算。</Text>
          </Card>
          {data.blockedOutfits.map((o) => (
            <Card key={o.id}>
              <Text style={ui.error}>暂不能恢复：{o.name}</Text>
              <Text style={ui.muted}>请先恢复：{o.dependencies.map((d) => d.name).join("、")}</Text>
            </Card>
          ))}
          {!result && (
            <Button
              variant="primary"
              label={op.busy ? "恢复中…" : "确认恢复可恢复内容"}
              disabled={op.busy || (!data.restoredItems.length && !data.restoredOutfits.length)}
              onPress={() =>
                void op.run(async (signal) =>
                  setResult(
                    await api.request(
                      `/api/trash/${encodeURIComponent(kind)}/${encodeURIComponent(id)}/restore`,
                      restoreSchema,
                      { method: "POST", body: { revision: data.revision }, signal },
                    ),
                  ),
                )
              }
            />
          )}
        </>
      )}
      {!!op.error && (
        <Card>
          <Text style={ui.error}>{op.error}</Text>
          <Button label="重新检查恢复依赖" onPress={r.reload} />
        </Card>
      )}
      <Button label="返回回收站" onPress={() => router.dismissTo("/trash")} />
    </Page>
  );
}
