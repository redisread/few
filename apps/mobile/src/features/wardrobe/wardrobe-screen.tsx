import { garmentTypes, seasonLabels } from "@palette/api/garment-types";
import { router } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button } from "../../components/ui/button";
import { colors, outline } from "../../theme/tokens";
import { SignOutButton } from "../auth/session-gate";
import { PrivateImage } from "./private-image";
import { useItemList } from "./use-item-list";

export default function WardrobeScreen() {
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const list = useItemList(query);
  const submit = () => setQuery(draft.trim());
  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <FlatList
        data={list.data?.items ?? []}
        keyExtractor={(item) => item.id}
        numColumns={2}
        contentContainerStyle={styles.content}
        columnWrapperStyle={styles.row}
        refreshing={list.busy && !list.appending}
        onRefresh={list.refresh}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text style={styles.brand}>
              衣谱 <Text style={styles.wordmark}>Palette</Text>
            </Text>
            <Text style={styles.title}>我的衣橱</Text>
            <Text style={styles.description}>看清已有的衣物，发现更多搭配可能。</Text>
            <View style={styles.search}>
              <TextInput
                style={styles.input}
                accessibilityLabel="搜索衣物"
                placeholder="搜索名称、品牌或颜色"
                value={draft}
                onChangeText={setDraft}
                maxLength={100}
                returnKeyType="search"
                onSubmitEditing={submit}
              />
              <Button label="搜索" onPress={submit} />
            </View>
            {list.data && (
              <Text style={styles.description}>
                {list.data.totalCount} 件衣物 · 衣橱共 {list.data.currentCount} 件
              </Text>
            )}
            {list.error ? (
              <View style={styles.notice}>
                <Text accessibilityRole="alert" style={styles.description}>
                  {list.error}
                </Text>
                <Button label="重新加载衣橱" onPress={list.refresh} disabled={list.busy} />
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          list.busy ? (
            <ActivityIndicator accessibilityLabel="衣橱加载中" color={colors.primary} />
          ) : !list.error ? (
            <View style={styles.notice}>
              <Text style={styles.itemName}>
                {query ? "没有找到符合条件的衣物" : "衣橱还是空的"}
              </Text>
              <Text style={styles.description}>
                {query
                  ? "试试其他名称、品牌或颜色。"
                  : "可以先在网页版添加衣物，移动端添加功能将在下一步接入。"}
              </Text>
            </View>
          ) : undefined
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`查看${item.name}`}
            onPress={() => router.push({ pathname: "/items/[id]", params: { id: item.id } })}
            style={({ pressed }) => [styles.card, pressed && { opacity: 0.8 }]}
          >
            <PrivateImage
              key={item.imageId ?? "empty"}
              id={item.imageId}
              name={item.name}
              background={item.colorHex}
            />
            <View style={styles.cardBody}>
              <Text style={styles.itemName}>{item.name}</Text>
              <Text style={styles.description}>
                {garmentTypes.find((type) => type.id === item.typeId)?.name}
                {item.brand ? ` · ${item.brand}` : ""}
              </Text>
              <Text style={styles.description}>
                {item.seasons.map((season) => seasonLabels[season]).join(" · ")}
              </Text>
            </View>
          </Pressable>
        )}
        ListFooterComponent={
          <View style={styles.footer}>
            {list.data?.nextCursor ? (
              <Button
                label={list.appending ? "正在加载…" : "加载更多"}
                disabled={list.busy}
                onPress={list.more}
              />
            ) : null}
            <SignOutButton />
            <Text style={styles.description}>穿得自在 · 留下喜欢</Text>
          </View>
        }
      />
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: 20, paddingBottom: 36, maxWidth: 720, width: "100%", alignSelf: "center" },
  header: { gap: 16, paddingBottom: 20 },
  brand: { fontSize: 30, fontWeight: "900", color: colors.ink },
  wordmark: { fontSize: 18, color: colors.primary },
  title: { fontSize: 28, fontWeight: "800", color: colors.ink },
  description: { fontSize: 14, lineHeight: 22, color: colors.muted },
  search: { gap: 12 },
  input: {
    ...outline,
    padding: 12,
    minHeight: 50,
    fontSize: 16,
    color: colors.ink,
    backgroundColor: colors.white,
  },
  notice: { ...outline, padding: 18, gap: 12, backgroundColor: colors.secondary },
  row: { gap: 14, marginBottom: 18 },
  card: {
    ...outline,
    flex: 1,
    maxWidth: "48%",
    overflow: "hidden",
    backgroundColor: colors.white,
    boxShadow: "3px 3px 0px #1a1d1f",
  },
  cardBody: { padding: 12, gap: 6 },
  itemName: { fontSize: 16, fontWeight: "700", color: colors.ink },
  footer: { gap: 20, paddingTop: 20, paddingBottom: 20 },
});
