import { garmentTypes, seasonLabels } from "@palette/api/garment-types";
import type { ItemDetail, Scene } from "@palette/api/item-contracts";
import { router, Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { Button } from "../../components/ui/button";
import { Page } from "../../components/ui/layout";
import { colors, outline } from "../../theme/tokens";
import { useWardrobeAccess } from "./access";
import { ImageGallery } from "./image-gallery";
import { WardrobeReadError } from "./reader";

export default function ItemScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { reader, refreshAuth } = useWardrobeAccess();
  const [data, setData] = useState<{ item: ItemDetail; scenes: Scene[] } | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useFocusEffect(
    // biome-ignore lint/correctness/useExhaustiveDependencies: attempt 是用户主动重试的触发信号。
    useCallback(() => {
      const controller = new AbortController();
      setData(null);
      setError("");
      void Promise.all([reader.detail(id, controller.signal), reader.scenes(controller.signal)])
        .then(([item, wardrobe]) => {
          if (!controller.signal.aborted) setData({ item, scenes: wardrobe.scenes });
        })
        .catch((error) => {
          if (controller.signal.aborted) return;
          if (error instanceof WardrobeReadError && [401, 403].includes(error.status))
            refreshAuth();
          setError(error instanceof WardrobeReadError ? error.message : "网络连接中断，请重试。");
        });
      return () => controller.abort();
    }, [id, reader, refreshAuth, attempt]),
  );
  const item = data?.item.id === id ? data.item : null;
  return (
    <Page
      footer={
        item && (
          <Button
            variant="primary"
            label="编辑衣物"
            onPress={() => router.push({ pathname: "/items/[id]/edit", params: { id } })}
          />
        )
      }
    >
      <Stack.Screen
        options={{
          headerRight: () =>
            item ? (
              <Button
                variant="ghost"
                label="更多"
                onPress={() => router.push({ pathname: "/items/[id]/manage", params: { id } })}
              />
            ) : null,
        }}
      />
      {error ? (
        <View style={styles.note}>
          <Text accessibilityRole="alert" style={styles.text}>
            {error}
          </Text>
          <Button label="重试" onPress={() => setAttempt((value) => value + 1)} />
        </View>
      ) : !item ? (
        <View style={styles.picture}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.description}>正在读取衣物…</Text>
        </View>
      ) : (
        <>
          <ImageGallery
            key={item.id}
            ids={item.imageIds}
            name={item.name}
            background={item.colorHex}
          />
          <Text style={styles.title}>{item.name}</Text>
          <Text style={styles.metadata}>
            {garmentTypes.find((type) => type.id === item.typeId)?.name} ·{" "}
            {item.colorName ?? "未填写颜色"}
          </Text>
          <View style={styles.note}>
            <Text style={styles.text}>衣物信息</Text>
            <Text style={styles.description}>品牌：{item.brand || "未填写"}</Text>
            <Text style={styles.description}>
              季节：{item.seasons.map((season) => seasonLabels[season]).join(" · ") || "未填写"}
            </Text>
            <Text style={styles.description}>
              场景：
              {item.sceneIds
                .map(
                  (sceneId) =>
                    data?.scenes.find((scene) => scene.id === sceneId)?.name ?? "未命名场景",
                )
                .join(" · ") || "未填写"}
            </Text>
            <Text style={styles.description}>
              价格：{item.priceFen === null ? "未填写" : `¥${(item.priceFen / 100).toFixed(2)}`}
            </Text>
            <Text style={styles.description}>购入日期：{item.purchasedOn || "未填写"}</Text>
            <Text style={styles.description}>备注：{item.notes || "未填写"}</Text>
          </View>
        </>
      )}
    </Page>
  );
}
const styles = StyleSheet.create({
  content: {
    padding: 24,
    paddingBottom: 48,
    gap: 16,
    maxWidth: 640,
    width: "100%",
    alignSelf: "center",
  },
  picture: {
    ...outline,
    minHeight: 300,
    overflow: "hidden",
    justifyContent: "center",
    gap: 12,
    backgroundColor: colors.secondary,
  },
  title: { fontSize: 28, fontWeight: "800", color: colors.ink },
  metadata: { fontSize: 17, lineHeight: 26, color: colors.muted },
  note: { ...outline, backgroundColor: colors.white, padding: 20, gap: 12 },
  text: { fontSize: 18, fontWeight: "700", color: colors.ink },
  description: { fontSize: 16, lineHeight: 27, color: colors.muted },
});
