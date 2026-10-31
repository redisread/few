import { categories, categoryLabels } from "@palette/api/garment-types";
import type { OutfitItem } from "@palette/api/outfit-contracts";
import {
  createdSchema,
  mutationSchema,
  outfitResponseSchema,
  outfitsSchema,
} from "@palette/api/responses";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { Heart } from "lucide-react-native";
import { useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { Button } from "../../components/ui/button";
import { Card, Choice, LoadState, Page, ui } from "../../components/ui/layout";
import { cursorQuery, Pager } from "../../components/ui/pager";
import { useOperation } from "../../data/use-operation";
import { useResource } from "../../data/use-resource";
import { colors } from "../../theme/tokens";
import { useWardrobeAccess } from "../wardrobe/access";
import { PrivateImage } from "../wardrobe/private-image";
export const statusLabels = { valid: "有效", draft: "草稿", invalid: "失效" };
export function Combination({
  items,
  onRemove,
  disabled,
}: {
  items: OutfitItem[];
  onRemove?: (id: string) => void;
  disabled?: boolean;
}) {
  return (
    <>
      {categories.map((category) => {
        const group = items.filter((i) => i.category === category);
        return group.length ? (
          <View key={category} style={{ gap: 10 }}>
            <Text style={ui.text}>{categoryLabels[category]}</Text>
            <View style={ui.row}>
              {group.map((item) => (
                <View key={item.id} style={{ width: "46%", gap: 6 }}>
                  <View>
                    <PrivateImage id={item.imageId} name={item.name} height={130} />
                    {onRemove && (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`移除 ${item.name}`}
                        disabled={disabled}
                        onPress={() => onRemove(item.id)}
                        style={{
                          position: "absolute",
                          top: 0,
                          right: 0,
                          minWidth: 44,
                          minHeight: 44,
                          alignItems: "center",
                          justifyContent: "center",
                          backgroundColor: "#ffffffed",
                          borderRadius: 22,
                        }}
                      >
                        <Text style={ui.text}>×</Text>
                      </Pressable>
                    )}
                  </View>
                  <Text style={ui.muted}>
                    {item.name}
                    {item.cleared ? "（已清理）" : ""}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ) : null;
      })}
    </>
  );
}
export function OutfitList() {
  const [filter, setFilter] = useState("all");
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const r = useResource(
    `/api/outfits?limit=20&filter=${filter}${cursorQuery(cursors)}`,
    outfitsSchema,
  );
  return (
    <Page onRefresh={r.reload} refreshing={r.loading}>
      <View style={ui.row}>
        {Object.entries({
          all: "全部",
          favorite: "收藏",
          valid: "有效",
          invalid: "失效",
          draft: "草稿",
        }).map(([key, label]) => (
          <Choice
            key={key}
            label={label}
            selected={filter === key}
            onPress={() => {
              setFilter(key);
              setCursors([null]);
            }}
          />
        ))}
      </View>
      <LoadState loading={r.loading} error={r.error} retry={r.reload} />
      {r.data && (
        <Text style={ui.muted}>
          共 {r.data.counts.total} 套 · 收藏 {r.data.counts.favorite} 套
        </Text>
      )}
      {r.data?.outfits.length === 0 && (
        <Card>
          <Text style={ui.text}>这里还没有穿搭</Text>
          <Text style={ui.muted}>衣物不足也能保存为草稿。</Text>
        </Card>
      )}
      {r.data?.outfits.map((o) => (
        <Pressable
          key={o.id}
          accessibilityRole="button"
          accessibilityLabel={`查看${o.name}，${statusLabels[o.status]}`}
          onPress={() => router.push({ pathname: "/outfits/[id]", params: { id: o.id } })}
          style={({ pressed }) => [ui.card, { opacity: pressed ? 0.75 : 1 }]}
        >
          {o.imageId ? (
            <PrivateImage id={o.imageId} name={o.name} height={220} />
          ) : (
            <View style={ui.row}>
              {o.items.slice(0, 4).map((i) => (
                <View key={i.id} style={{ width: "46%" }}>
                  <PrivateImage id={i.imageId} name={i.name} height={110} />
                </View>
              ))}
            </View>
          )}
          <Text style={ui.text}>
            {o.name} · {statusLabels[o.status]}
            {o.isFavorite ? " · 已收藏" : ""}
          </Text>
        </Pressable>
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
export function OutfitDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { api } = useWardrobeAccess();
  const r = useResource(`/api/outfits/${id}`, outfitResponseSchema);
  const op = useOperation();
  const o = r.data?.outfit;
  return (
    <Page
      onRefresh={r.reload}
      refreshing={r.loading}
      footer={
        o ? (
          <Button
            variant="primary"
            label="编辑穿搭"
            disabled={op.busy}
            onPress={() => router.push({ pathname: "/outfits/[id]/edit", params: { id } })}
          />
        ) : undefined
      }
    >
      <Stack.Screen
        options={{
          headerRight: () =>
            o ? (
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={o.isFavorite ? "取消收藏" : "收藏穿搭"}
                  accessibilityState={{ selected: o.isFavorite, disabled: op.busy }}
                  style={{ padding: 12 }}
                  disabled={op.busy}
                  onPress={() =>
                    void op.run(async (signal) => {
                      await api.request(`/api/outfits/${id}/favorite`, mutationSchema, {
                        method: "POST",
                        body: { revision: o.revision, favorite: !o.isFavorite },
                        signal,
                      });
                      r.reload();
                    })
                  }
                >
                  <Heart
                    size={24}
                    color={colors.primary}
                    fill={o.isFavorite ? colors.primary : "transparent"}
                  />
                </Pressable>
                <Button
                  label="更多"
                  variant="ghost"
                  disabled={op.busy}
                  onPress={() =>
                    Alert.alert("穿搭操作", o.name, [
                      { text: "取消", style: "cancel" },
                      {
                        text: "复制穿搭",
                        onPress: () =>
                          void op.run(async (signal) => {
                            const result = await api.request(
                              `/api/outfits/${id}/copy`,
                              createdSchema,
                              {
                                method: "POST",
                                body: { revision: o.revision },
                                signal,
                              },
                            );
                            router.replace({
                              pathname: "/outfits/[id]/edit",
                              params: { id: result.id },
                            });
                          }),
                      },
                      {
                        text: "移入回收站",
                        style: "destructive",
                        onPress: () =>
                          Alert.alert("删除穿搭", `将“${o.name}”移入回收站，衣物不受影响。`, [
                            { text: "取消", style: "cancel" },
                            {
                              text: "删除",
                              style: "destructive",
                              onPress: () =>
                                void op.run(async (signal) => {
                                  await api.request(`/api/outfits/${id}/delete`, mutationSchema, {
                                    method: "POST",
                                    body: { revision: o.revision },
                                    signal,
                                  });
                                  router.dismissTo("/outfits");
                                }),
                            },
                          ]),
                      },
                    ])
                  }
                />
              </View>
            ) : null,
        }}
      />
      <LoadState loading={r.loading} error={r.error} retry={r.reload} />
      {o && (
        <>
          {o.imageId && <PrivateImage id={o.imageId} name={o.name} height={280} />}
          <Text style={ui.title}>{o.name}</Text>
          <Text style={ui.text}>
            {statusLabels[o.status]}
            {o.isFavorite ? " · 已收藏" : ""}
          </Text>
          {o.status === "invalid" && (
            <Text style={ui.error}>包含已清理衣物，请编辑替换或移除这些衣物。</Text>
          )}
          {o.status === "draft" && (
            <Text style={ui.muted}>
              {o.missingGroups.length
                ? `还缺：${o.missingGroups.map((group) => group.map((category) => categoryLabels[category]).join("、")).join("；或")}`
                : "完整搭配需要上装＋下装＋鞋履，或连体＋鞋履。"}
            </Text>
          )}
          <Card>
            <Combination items={o.items} />
            {!o.items.length && <Text style={ui.muted}>尚未选择衣物。</Text>}
          </Card>
        </>
      )}
      {!!op.error && (
        <Card>
          <Text style={ui.error}>{op.error}</Text>
          <Button label="刷新最新穿搭" onPress={r.reload} />
        </Card>
      )}
    </Page>
  );
}
