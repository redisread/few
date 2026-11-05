import type { ItemDetail, Scene } from "@palette/api/item-contracts";
import { impactSchema } from "@palette/api/responses";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { Button } from "../../components/ui/button";
import { LoadState, Page, ui } from "../../components/ui/layout";
import { useResource } from "../../data/use-resource";
import { colors, outline } from "../../theme/tokens";
import { useWardrobeAccess } from "./access";
import { detailColumns, itemAttributes } from "./detail-presentation";
import { ImageGallery } from "./image-gallery";
import { PrivateImage } from "./private-image";
import { WardrobeReadError } from "./reader";

export default function ItemScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { reader, refreshAuth } = useWardrobeAccess();
  const [data, setData] = useState<{ item: ItemDetail; scenes: Scene[] } | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const { width, fontScale } = useWindowDimensions();
  const [contentWidth, setContentWidth] = useState(Math.min(width, 720) - 32);
  const columns = detailColumns(contentWidth, fontScale);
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
          <View
            onLayout={(event) => setContentWidth(event.nativeEvent.layout.width)}
            style={styles.content}
          >
            <View style={[styles.overview, columns === 1 && styles.stacked]}>
              <Pressable
                accessibilityRole={item.imageIds.length ? "button" : "image"}
                disabled={item.imageIds.length === 0}
                accessibilityLabel={
                  item.imageIds.length
                    ? `查看${item.name}的图片，共${item.imageIds.length}张`
                    : "暂无图片"
                }
                onPress={() => setGalleryOpen(true)}
                style={styles.preview}
              >
                <PrivateImage
                  id={item.imageIds[0] ?? null}
                  name={item.name}
                  background={item.colorHex}
                  height={112}
                />
                {item.imageIds.length > 0 && (
                  <Text style={styles.imageHint}>查看图片 · {item.imageIds.length}</Text>
                )}
              </Pressable>
              <Text accessibilityRole="header" style={styles.title}>
                {item.name}
              </Text>
            </View>
            <View style={styles.attributes}>
              {itemAttributes(item).map((field) => (
                <View
                  key={field.label}
                  style={[styles.field, { width: columns === 2 ? "47%" : "100%" }]}
                >
                  <Text style={styles.label}>{field.label}</Text>
                  {field.tags ? (
                    <AttributeTags values={field.tags} colorHex={field.colorHex} />
                  ) : (
                    <Text style={styles.value}>{field.value}</Text>
                  )}
                </View>
              ))}
            </View>
            {item.sceneIds.length > 0 && (
              <View style={styles.field}>
                <Text style={styles.label}>适用场景</Text>
                <AttributeTags
                  values={item.sceneIds.map(
                    (sceneId) =>
                      data?.scenes.find((scene) => scene.id === sceneId)?.name ?? "未命名场景",
                  )}
                />
              </View>
            )}
            {!!item.notes?.trim() && (
              <View style={styles.field}>
                <Text style={styles.label}>备注</Text>
                <Text style={styles.value}>{item.notes}</Text>
              </View>
            )}
            <View style={styles.attributes}>
              {(
                [
                  ["copy", "复制衣物"],
                  ["clearance", "清理衣物"],
                  ["delete", "移入回收站"],
                ] as const
              ).map(([action, label]) => (
                <View key={action} style={{ width: columns === 2 ? "47%" : "100%" }}>
                  <Button
                    label={label}
                    variant={action === "delete" ? "danger" : "secondary"}
                    onPress={() =>
                      router.push({ pathname: "/items/[id]/manage", params: { id, action } })
                    }
                  />
                </View>
              ))}
            </View>
            <Text style={ui.muted}>不再穿的衣物可清理，重复或误录可移入回收站</Text>
            <ItemRelated key={item.id} id={item.id} />
          </View>
          <Modal
            visible={galleryOpen}
            animationType="fade"
            presentationStyle="pageSheet"
            onRequestClose={() => setGalleryOpen(false)}
          >
            <Page footer={<Button label="关闭图片" onPress={() => setGalleryOpen(false)} />}>
              <Text style={styles.text}>{item.name}</Text>
              <ImageGallery
                key={item.id}
                ids={item.imageIds}
                name={item.name}
                background={item.colorHex}
              />
            </Page>
          </Modal>
        </>
      )}
    </Page>
  );
}
function AttributeTags({ values, colorHex }: { values: string[]; colorHex?: string }) {
  return (
    <View style={styles.tags}>
      {values.map((value) => (
        <View key={value} style={styles.tag}>
          {colorHex && (
            <View accessible={false} style={[styles.swatch, { backgroundColor: colorHex }]} />
          )}
          <Text style={styles.tagText}>{value}</Text>
        </View>
      ))}
    </View>
  );
}
function ItemRelated({ id }: { id: string }) {
  const related = useResource(`/api/items/${id}/impact`, impactSchema);
  return (
    <View style={{ gap: 12 }}>
      <Text accessibilityRole="header" style={styles.text}>
        关联穿搭{related.data ? ` · ${related.data.outfits.length}` : ""}
      </Text>
      <LoadState loading={related.loading} error={related.error} retry={related.reload} />
      {related.data?.outfits.length === 0 && (
        <Text style={styles.description}>还没有穿搭使用这件衣物。</Text>
      )}
      {related.data?.outfits.map((outfit) => (
        <Pressable
          key={outfit.id}
          accessibilityRole="button"
          accessibilityLabel={`${outfit.name}，${outfit.summary}`}
          onPress={() => router.push({ pathname: "/outfits/[id]", params: { id: outfit.id } })}
          style={{ minHeight: 48, gap: 4, paddingVertical: 8 }}
        >
          <Text style={styles.value}>{outfit.name}</Text>
          <Text style={styles.label}>{outfit.summary}</Text>
        </Pressable>
      ))}
      <Button
        label="查看这件衣物的清理记录"
        variant="ghost"
        onPress={() => router.push({ pathname: "/clearances", params: { itemId: id } })}
      />
    </View>
  );
}
const styles = StyleSheet.create({
  picture: {
    ...outline,
    minHeight: 300,
    overflow: "hidden",
    justifyContent: "center",
    gap: 12,
    backgroundColor: colors.secondary,
  },
  content: { gap: 24 },
  overview: { flexDirection: "row", alignItems: "center", gap: 16 },
  stacked: { flexDirection: "column", alignItems: "flex-start" },
  preview: { width: 112, borderRadius: 16, overflow: "hidden", backgroundColor: colors.secondary },
  imageHint: { padding: 6, textAlign: "center", color: colors.primary, fontSize: 12 },
  title: { flexShrink: 1, fontSize: 24, fontWeight: "800", color: colors.ink },
  attributes: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 16 },
  field: { gap: 6 },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  tag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    maxWidth: "100%",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  tagText: { flexShrink: 1, fontSize: 14, lineHeight: 21, color: colors.ink },
  swatch: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.muted,
    flexShrink: 0,
  },
  label: { fontSize: 13, color: colors.muted },
  value: { fontSize: 16, lineHeight: 24, color: colors.ink },
  note: { ...outline, backgroundColor: colors.white, padding: 20, gap: 12 },
  text: { fontSize: 18, fontWeight: "700", color: colors.ink },
  description: { fontSize: 16, lineHeight: 27, color: colors.muted },
});
