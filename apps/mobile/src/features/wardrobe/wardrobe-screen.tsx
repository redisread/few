import {
  categories,
  categoryLabels,
  garmentTypes,
  seasonLabels,
  seasons,
} from "@palette/api/garment-types";
import { bootstrapSchema } from "@palette/api/item-contracts";
import { router } from "expo-router";
import { Search, SlidersHorizontal } from "lucide-react-native";
import { useReducer, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button } from "../../components/ui/button";
import { Card, Choice, ui } from "../../components/ui/layout";
import { useResource } from "../../data/use-resource";
import { colors, outline } from "../../theme/tokens";
import { PrivateImage } from "./private-image";
import { QuickTypeFilters } from "./quick-type-filters";
import { reduceTypeFilter } from "./type-filter-state";
import { useItemList } from "./use-item-list";

export default function WardrobeScreen() {
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [typeFilter, selectTypeFilter] = useReducer(reduceTypeFilter, { category: "", typeId: "" });
  const { category, typeId } = typeFilter;
  const quickFilters = Platform.OS === "ios";
  const [season, setSeason] = useState<string[]>([]);
  const [sceneId, setSceneId] = useState("");
  const scenes = useResource("/api/scenes", bootstrapSchema);
  const filters = new URLSearchParams({
    category,
    type: typeId,
    season: season.join(","),
    scene: sceneId,
  }).toString();
  const filtered = !!(query || category || typeId || season.length || sceneId);
  const list = useItemList(query, filters);
  const submit = () => setQuery(draft.trim());
  return (
    <SafeAreaView style={styles.safe} edges={["left", "right"]}>
      <FlatList
        // 非透明导航栏已处理安全区，列表从导航栏下方开始。
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustContentInsets={false}
        keyboardShouldPersistTaps={quickFilters ? "handled" : undefined}
        data={list.data?.items ?? []}
        keyExtractor={(item) => item.id}
        numColumns={2}
        contentContainerStyle={styles.content}
        columnWrapperStyle={styles.row}
        refreshing={list.refreshing}
        onRefresh={list.pullToRefresh}
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.search}>
              <View style={styles.searchInput}>
                <TextInput
                  style={styles.input}
                  accessibilityLabel="搜索衣物"
                  placeholder="名称、品牌或颜色"
                  value={draft}
                  onChangeText={setDraft}
                  maxLength={100}
                  returnKeyType="search"
                  onSubmitEditing={submit}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="搜索"
                  onPress={submit}
                  style={styles.icon}
                >
                  <Search size={20} color={colors.primary} />
                </Pressable>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={showFilters ? "收起筛选" : "筛选衣物"}
                accessibilityState={{ expanded: showFilters }}
                onPress={() => setShowFilters((v) => !v)}
                style={[
                  styles.icon,
                  {
                    backgroundColor: filtered || showFilters ? colors.secondary : colors.white,
                    borderRadius: 14,
                  },
                ]}
              >
                <SlidersHorizontal size={22} color={colors.primary} />
              </Pressable>
            </View>
            {quickFilters && (
              <QuickTypeFilters
                value={typeFilter}
                onCategory={(category) => selectTypeFilter({ category })}
                onType={(typeId) => selectTypeFilter({ typeId })}
              />
            )}
            {showFilters && (
              <Card>
                {!quickFilters && (
                  <>
                    <Text style={ui.text}>部位与类型</Text>
                    <View style={ui.row}>
                      {categories.map((c) => (
                        <Choice
                          key={c}
                          label={categoryLabels[c]}
                          selected={category === c}
                          onPress={() => {
                            selectTypeFilter({ category: c });
                          }}
                        />
                      ))}
                    </View>
                    {category && (
                      <View style={ui.row}>
                        {garmentTypes
                          .filter((t) => t.category === category)
                          .map((t) => (
                            <Choice
                              key={t.id}
                              label={t.name}
                              selected={typeId === t.id}
                              onPress={() => selectTypeFilter({ typeId: t.id })}
                            />
                          ))}
                      </View>
                    )}
                  </>
                )}
                <Text style={ui.text}>季节（可多选）</Text>
                <View style={ui.row}>
                  <Choice
                    label="全部"
                    selected={season.length === 0}
                    onPress={() => {
                      setSeason([]);
                    }}
                  />
                  {seasons.map((v) => (
                    <Choice
                      key={v}
                      label={seasonLabels[v]}
                      selected={season.includes(v)}
                      onPress={() =>
                        setSeason((previous) =>
                          seasons.filter((s) =>
                            s === v ? !previous.includes(s) : previous.includes(s),
                          ),
                        )
                      }
                    />
                  ))}
                </View>
                <Text style={ui.text}>场景</Text>
                <View style={ui.row}>
                  {scenes.data?.scenes.map((v) => (
                    <Choice
                      key={v.id}
                      label={v.name}
                      selected={sceneId === v.id}
                      onPress={() => setSceneId(sceneId === v.id ? "" : v.id)}
                    />
                  ))}
                </View>
                {scenes.error && <Button label="重新加载场景" onPress={scenes.reload} />}
                <Button
                  label="清空筛选与搜索"
                  onPress={() => {
                    selectTypeFilter({ category: "" });
                    setSeason([]);
                    setSceneId("");
                    setDraft("");
                    setQuery("");
                  }}
                />
              </Card>
            )}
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
                {filtered ? "没有找到符合条件的衣物" : "衣橱还是空的"}
              </Text>
              <Text style={styles.description}>
                {filtered
                  ? quickFilters
                    ? "试试其他部位、类型，或调整搜索和筛选条件。"
                    : "试试其他名称、品牌或颜色。"
                  : "点击添加衣物，拍照或从相册选择第一件单品。"}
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
              <Text style={styles.itemName} numberOfLines={2}>
                {item.name}
              </Text>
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
            <Text style={styles.description}>穿得自在 · 留下喜欢</Text>
          </View>
        }
      />
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingBottom: 36, maxWidth: 720, width: "100%", alignSelf: "center" },
  header: { gap: 12, paddingBottom: 16 },
  description: { fontSize: 14, lineHeight: 22, color: colors.muted },
  search: { flexDirection: "row", alignItems: "center", gap: 8 },
  searchInput: {
    ...outline,
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 12,
    backgroundColor: colors.white,
    borderRadius: 14,
  },
  icon: { minWidth: 48, minHeight: 48, alignItems: "center", justifyContent: "center" },
  input: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 12,
    paddingLeft: 8,
    minHeight: 48,
    fontSize: 16,
    color: colors.ink,
  },
  notice: { ...outline, padding: 18, gap: 12, backgroundColor: colors.secondary },
  row: { gap: 12, marginBottom: 14 },
  card: {
    ...outline,
    flex: 1,
    maxWidth: "48%",
    overflow: "hidden",
    backgroundColor: colors.white,
  },
  cardBody: { padding: 12, gap: 4 },
  itemName: { fontSize: 16, fontWeight: "700", color: colors.ink },
  footer: { gap: 20, paddingTop: 20, paddingBottom: 20 },
});
