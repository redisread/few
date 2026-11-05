import { clearanceSchema, dispositionLabels, dispositions } from "@palette/api/lifecycle";
import { createdSchema, impactSchema, mutationSchema } from "@palette/api/responses";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Text, View } from "react-native";
import { Button } from "../../components/ui/button";
import { Card, Choice, Field, LoadState, Page, Section, ui } from "../../components/ui/layout";
import { useOperation } from "../../data/use-operation";
import { useResource } from "../../data/use-resource";
import { useWardrobeAccess } from "../wardrobe/access";
import { clearanceConfirmation, restoreConfirmation } from "./confirmation";
export default function ItemActions() {
  const { id, action: selectedAction } = useLocalSearchParams<{ id: string; action?: string }>();
  const { api } = useWardrobeAccess();
  const resource = useResource(`/api/items/${id}/impact`, impactSchema);
  const op = useOperation();
  const [clearing, setClearing] = useState(selectedAction === "clearance");
  const today = new Date();
  const [date, setDate] = useState(
    `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`,
  );
  const [disposition, setDisposition] = useState<(typeof dispositions)[number]>("other");
  const [reason, setReason] = useState("");
  const data = resource.data;
  const action = (path: string, body: unknown) =>
    op.run(async (signal) => {
      await api.request(path, mutationSchema, { method: "POST", body, signal });
      router.dismissTo("/");
    });
  function clear() {
    if (!data) return;
    const input = clearanceSchema.safeParse({
      revision: data.revision,
      clearedOn: date,
      disposition,
      reason,
    });
    if (!input.success) {
      Alert.alert("检查清理信息", input.error.issues[0]?.message);
      return;
    }
    Alert.alert("确认清理", clearanceConfirmation(data.outfits), [
      { text: "取消", style: "cancel" },
      { text: "确认清理", onPress: () => void action(`/api/items/${id}/clearance`, input.data) },
    ]);
  }
  function remove(cascade: boolean) {
    if (!data) return;
    Alert.alert(
      "移入回收站",
      `${data.item.name}${cascade ? `及 ${data.outfits.length} 套关联穿搭：\n${data.outfits.map((o) => o.name).join("、")}` : ""}\n其他衣物不受影响，可从回收站恢复。`,
      [
        { text: "取消", style: "cancel" },
        {
          text: "确认删除",
          style: "destructive",
          onPress: () =>
            void action(`/api/items/${id}/delete`, { revision: data.revision, cascade }),
        },
      ],
    );
  }
  return (
    <Page onRefresh={resource.reload} refreshing={resource.loading}>
      <LoadState loading={resource.loading} error={resource.error} retry={resource.reload} />
      {data && (
        <>
          <Text style={ui.title}>{data.item.name}</Text>
          {data.outfits.length > 0 && (
            <Card>
              <Text style={ui.text}>关联穿搭 {data.outfits.length} 套</Text>
              {data.outfits.map((o) => (
                <Text key={o.id} style={ui.muted}>
                  {o.name} · {o.summary}
                </Text>
              ))}
            </Card>
          )}
          {(!selectedAction || selectedAction === "copy") && (
            <Button
              label="复制为新衣物"
              disabled={op.busy}
              onPress={() =>
                void op.run(async (signal) => {
                  const result = await api.request(`/api/items/${id}/copy`, createdSchema, {
                    method: "POST",
                    body: { revision: data.revision },
                    signal,
                  });
                  router.replace({ pathname: "/items/[id]/edit", params: { id: result.id } });
                })
              }
            />
          )}
          {(!selectedAction || selectedAction === "clearance") &&
            (data.clearance ? (
              <Card>
                <Text style={ui.text}>
                  已于 {data.clearance.clearedOn} 清理 ·{" "}
                  {dispositionLabels[data.clearance.disposition]}
                </Text>
                <Text style={ui.muted}>{data.clearance.reason || "未填写原因"}</Text>
                <Button
                  variant="primary"
                  label="恢复到衣橱"
                  disabled={op.busy}
                  onPress={() =>
                    Alert.alert("恢复衣物", restoreConfirmation(data.outfits), [
                      { text: "取消", style: "cancel" },
                      {
                        text: "恢复",
                        onPress: () =>
                          void action(`/api/items/${id}/clearance/restore`, {
                            revision: data.revision,
                          }),
                      },
                    ])
                  }
                />
              </Card>
            ) : (
              <Section
                title="清理衣物"
                expanded={clearing}
                onToggle={() => setClearing((value) => !value)}
              >
                <Text style={ui.muted}>移出当前衣橱，保留清理记录，可随时恢复。</Text>
                <Field
                  label="清理日期（YYYY-MM-DD）"
                  value={date}
                  onChangeText={setDate}
                  maxLength={10}
                  editable={!op.busy}
                />
                <View style={ui.row}>
                  {dispositions.map((v) => (
                    <Choice
                      key={v}
                      label={dispositionLabels[v]}
                      selected={v === disposition}
                      disabled={op.busy}
                      onPress={() => setDisposition(v)}
                    />
                  ))}
                </View>
                <Field
                  label="清理原因"
                  value={reason}
                  onChangeText={setReason}
                  maxLength={1000}
                  multiline
                  editable={!op.busy}
                />
                <Button
                  variant="primary"
                  label="查看影响并清理"
                  onPress={clear}
                  disabled={op.busy}
                />
              </Section>
            ))}
          {(!selectedAction || selectedAction === "delete") && (
            <Card>
              <Text style={ui.text}>移入回收站，可随时恢复。</Text>
              {data.outfits.length > 0 && (
                <Text style={ui.muted}>
                  仅删除衣物需先从这些穿搭中移除或替换它。其他衣物不受影响。
                </Text>
              )}
              <Button
                variant="danger"
                label="仅删除衣物"
                onPress={() => remove(false)}
                disabled={op.busy || data.outfits.length > 0}
              />
              {data.outfits.length > 0 && (
                <Button
                  variant="danger"
                  label="删除衣物及关联穿搭"
                  onPress={() => remove(true)}
                  disabled={op.busy}
                />
              )}
            </Card>
          )}
        </>
      )}
      {!!op.error && (
        <Card>
          <Text style={ui.error}>{op.error}</Text>
          <Button label="刷新影响清单" onPress={resource.reload} disabled={op.busy} />
        </Card>
      )}
    </Page>
  );
}
