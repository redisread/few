import { garmentTypes, seasonLabels } from "@palette/api/garment-types";
import type { ItemDetail, Scene } from "@palette/api/item-contracts";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import { Button } from "../../components/ui/button";
import { colors, outline } from "../../theme/tokens";
import { useWardrobeAccess } from "./access";
import { PrivateImage } from "./private-image";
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
  const back = () => (router.canGoBack() ? router.back() : router.replace("/"));
  const item = data?.item.id === id ? data.item : null;
  return (
    <ScrollView contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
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
          <View style={styles.picture}>
            <PrivateImage
              key={item.imageIds[0] ?? "empty"}
              id={item.imageIds[0] ?? null}
              name={item.name}
              height={300}
              background={item.colorHex}
            />
          </View>
          <Text style={styles.title}>{item.name}</Text>
          <Button
            label="编辑衣物"
            onPress={() => router.push({ pathname: "/items/[id]/edit", params: { id } })}
          />
          <Button
            label="复制、清理或删除"
            onPress={() => router.push({ pathname: "/items/[id]/manage", params: { id } })}
          />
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
          {item.imageIds.slice(1).map((imageId, index) => (
            <View key={imageId} style={styles.picture}>
              <PrivateImage id={imageId} name={`${item.name} 图片 ${index + 2}`} height={300} />
            </View>
          ))}
        </>
      )}
      <Button label="回到衣橱" onPress={back} />
    </ScrollView>
  );
}
const styles = StyleSheet.create({
  content: {
    padding: 24,
    paddingBottom: 48,
    gap: 24,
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
    boxShadow: "4px 4px 0px #1a1d1f",
  },
  title: { fontSize: 28, fontWeight: "800", color: colors.ink },
  metadata: { fontSize: 17, lineHeight: 26, color: colors.muted },
  note: { ...outline, backgroundColor: colors.white, padding: 20, gap: 12 },
  text: { fontSize: 18, fontWeight: "700", color: colors.ink },
  description: { fontSize: 16, lineHeight: 27, color: colors.muted },
});
