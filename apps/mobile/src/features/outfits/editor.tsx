import {
  categories,
  categoryLabels,
  garmentTypes,
  seasonLabels,
  seasons,
} from "@palette/api/garment-types";
import { bootstrapSchema, itemListSchema } from "@palette/api/item-contracts";
import { type OutfitItem, outfitInputSchema } from "@palette/api/outfit-contracts";
import { createdSchema, outfitResponseSchema } from "@palette/api/responses";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Alert, Modal, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button } from "../../components/ui/button";
import { Card, Choice, Field, LoadState, Page, Section, ui } from "../../components/ui/layout";
import { cursorQuery, Pager } from "../../components/ui/pager";
import { ApiError, errorMessage } from "../../data/api";
import { useFormExit } from "../../data/use-form-exit";
import { useOperation } from "../../data/use-operation";
import { useResource } from "../../data/use-resource";
import { colors } from "../../theme/tokens";
import { type DraftImage, ImageEditor, uploadImages } from "../media/image-editor";
import { useWardrobeAccess } from "../wardrobe/access";
import { PrivateImage } from "../wardrobe/private-image";
import { toggleSelection } from "./selection";
import { Combination } from "./views";
export default function OutfitEditor() {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [mediaBusy, setMediaBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { api, refreshAuth } = useWardrobeAccess();
  const [name, setName] = useState(""),
    [revision, setRevision] = useState(0),
    [selected, setSelected] = useState<OutfitItem[]>([]),
    [images, setImages] = useState<DraftImage[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const op = useOperation();
  const baseline = useRef("");
  const finish = useFormExit(
    ready && JSON.stringify([name, selected.map((i) => i.id), images]) !== baseline.current,
    op.busy || mediaBusy,
  );
  const [category, setCategory] = useState("top"),
    [search, setSearch] = useState(""),
    [query, setQuery] = useState(""),
    [cursors, setCursors] = useState<(string | null)[]>([null]);
  const [type, setType] = useState("");
  const [season, setSeason] = useState<string[]>([]);
  const [scene, setScene] = useState("");
  const [scenes, setScenes] = useState<{ id: string; name: string }[]>([]);
  const params = new URLSearchParams({ category, q: query, limit: "30" });
  if (type) params.set("type", type);
  if (season.length) params.set("season", season.join(","));
  if (scene) params.set("scene", scene);
  const picker = useResource(`/api/items?${params}${cursorQuery(cursors)}`, itemListSchema);
  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt 是明确放弃草稿后的重新读取。
  useEffect(() => {
    const c = new AbortController();
    setReady(false);
    setLoading(true);
    setError("");
    void (async () => {
      const b = await api.request("/api/bootstrap", bootstrapSchema, {
        method: "POST",
        body: {},
        signal: c.signal,
      });
      const o = id
        ? (await api.request(`/api/outfits/${id}`, outfitResponseSchema, { signal: c.signal }))
            .outfit
        : null;
      if (c.signal.aborted) return;
      setScenes(b.scenes);
      setName(o?.name ?? "");
      setRevision(o?.revision ?? b.revision);
      setSelected(o?.items ?? []);
      setImages(o?.imageId ? [{ key: o.imageId, id: o.imageId }] : []);
      baseline.current = JSON.stringify([
        o?.name ?? "",
        (o?.items ?? []).map((i) => i.id),
        o?.imageId ? [{ key: o.imageId, id: o.imageId }] : [],
      ]);
      setReady(true);
      setLoading(false);
    })().catch((e) => {
      if (!c.signal.aborted) {
        if (e instanceof ApiError && e.status === 401) refreshAuth();
        setError(errorMessage(e));
        setLoading(false);
      }
    });
    return () => c.abort();
  }, [api, id, attempt, refreshAuth]);
  const reload = () =>
    Alert.alert("重新载入", "将放弃当前草稿，读取最新穿搭。", [
      { text: "取消", style: "cancel" },
      { text: "载入", onPress: () => setAttempt((v) => v + 1) },
    ]);
  function save() {
    if (mediaBusy) return;
    const parsed = outfitInputSchema.safeParse({
      name,
      itemIds: selected.map((i) => i.id),
      imageId: null,
    });
    if (!parsed.success) {
      Alert.alert("检查穿搭", parsed.error.issues[0]?.message);
      return;
    }
    void op.run(async (signal) => {
      const ids = await uploadImages(
        api,
        images,
        (key, id) => setImages((rows) => rows.map((i) => (i.key === key ? { ...i, id } : i))),
        signal,
      );
      const result = await api.request(id ? `/api/outfits/${id}` : "/api/outfits", createdSchema, {
        method: id ? "PATCH" : "POST",
        body: { revision, outfit: { ...parsed.data, imageId: ids[0] ?? null } },
        signal,
      });
      finish(() => {
        const target = { pathname: "/outfits/[id]" as const, params: { id: result.id } };
        if (id) router.dismissTo(target);
        else router.replace(target);
      });
    });
  }
  return (
    <Page
      footer={
        ready ? (
          <Button
            variant="primary"
            label={op.busy ? "保存中…" : "保存穿搭"}
            onPress={save}
            disabled={op.busy || mediaBusy}
          />
        ) : undefined
      }
    >
      <LoadState loading={loading} error={error} retry={reload} />
      {ready && (
        <>
          <Field
            label="穿搭名称（可留空）"
            value={name}
            onChangeText={setName}
            maxLength={100}
            editable={!op.busy}
          />
          <Card>
            <Text style={ui.text}>已选 {selected.length} 件</Text>
            <Text style={ui.muted}>
              上装最多3件，下装／连体／鞋履各1件。还没搭配完整也可以保存。
            </Text>
            <Button label="添加衣物" onPress={() => setPickerOpen(true)} disabled={op.busy} />
            <Combination
              items={selected}
              onRemove={(itemId) =>
                setSelected((rows) => rows.filter((item) => item.id !== itemId))
              }
              disabled={op.busy}
            />
          </Card>
          <ImageEditor
            onBusyChange={setMediaBusy}
            images={images}
            onChange={setImages}
            max={1}
            disabled={op.busy}
          />
          <Modal
            visible={pickerOpen}
            animationType="slide"
            presentationStyle="fullScreen"
            onRequestClose={() => setPickerOpen(false)}
          >
            <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={["top"]}>
              <Page
                footer={
                  <Button
                    variant="primary"
                    label={`完成 · 已选 ${selected.length} 件`}
                    onPress={() => setPickerOpen(false)}
                  />
                }
              >
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                  }}
                >
                  <Text accessibilityRole="header" style={[ui.title, { flex: 1 }]}>
                    选择衣物
                  </Text>
                  <Button variant="ghost" label="关闭" onPress={() => setPickerOpen(false)} />
                </View>
                <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Field
                      label="搜索衣物"
                      value={search}
                      onChangeText={setSearch}
                      maxLength={100}
                    />
                  </View>
                  <Button
                    label="搜索"
                    onPress={() => {
                      setQuery(search.trim());
                      setCursors([null]);
                    }}
                  />
                </View>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 8 }}
                  keyboardShouldPersistTaps="handled"
                >
                  {categories.map((c) => (
                    <Choice
                      key={c}
                      label={categoryLabels[c]}
                      selected={category === c}
                      disabled={op.busy}
                      onPress={() => {
                        setCategory(c);
                        setType("");
                        setCursors([null]);
                      }}
                    />
                  ))}
                </ScrollView>
                <Section
                  title={`筛选${[type, season.length, scene].filter(Boolean).length ? ` · ${[type, season.length, scene].filter(Boolean).length} 项` : ""}`}
                  expanded={filtersOpen}
                  onToggle={() => setFiltersOpen((open) => !open)}
                >
                  <Text style={ui.text}>类型</Text>
                  <View style={ui.row}>
                    {garmentTypes
                      .filter((t) => t.category === category)
                      .map((t) => (
                        <Choice
                          key={t.id}
                          label={t.name}
                          selected={type === t.id}
                          disabled={op.busy}
                          onPress={() => {
                            setType(type === t.id ? "" : t.id);
                            setCursors([null]);
                          }}
                        />
                      ))}
                  </View>
                  <Text style={ui.text}>季节（可多选）</Text>
                  <View style={ui.row}>
                    <Choice
                      label="全部"
                      disabled={op.busy}
                      selected={season.length === 0}
                      onPress={() => {
                        setSeason([]);
                        setCursors([null]);
                      }}
                    />
                    {seasons.map((v) => (
                      <Choice
                        key={v}
                        label={seasonLabels[v]}
                        selected={season.includes(v)}
                        disabled={op.busy}
                        onPress={() => {
                          setSeason((previous) =>
                            seasons.filter((s) =>
                              s === v ? !previous.includes(s) : previous.includes(s),
                            ),
                          );
                          setCursors([null]);
                        }}
                      />
                    ))}
                  </View>
                  <Text style={ui.text}>场景</Text>
                  <View style={ui.row}>
                    {scenes.map((v) => (
                      <Choice
                        key={v.id}
                        label={v.name}
                        selected={scene === v.id}
                        disabled={op.busy}
                        onPress={() => {
                          setScene(scene === v.id ? "" : v.id);
                          setCursors([null]);
                        }}
                      />
                    ))}
                  </View>
                  <Button
                    label="清空筛选与搜索"
                    disabled={op.busy}
                    onPress={() => {
                      setType("");
                      setSeason([]);
                      setScene("");
                      setSearch("");
                      setQuery("");
                      setCursors([null]);
                    }}
                  />
                </Section>
                <LoadState loading={picker.loading} error={picker.error} retry={picker.reload} />
                {picker.data?.items.length === 0 && (
                  <Text style={ui.muted}>没有符合条件的衣物。</Text>
                )}
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
                  {picker.data?.items.map((i) => {
                    const checked = selected.some((item) => item.id === i.id);
                    const disabled =
                      picker.loading ||
                      !!picker.error ||
                      op.busy ||
                      (selected.length >= 40 && !checked);
                    const toggle = () =>
                      setSelected((rows) => toggleSelection(rows, { ...i, cleared: false }));
                    return (
                      <Pressable
                        key={i.id}
                        accessible={false}
                        disabled={disabled}
                        onPress={toggle}
                        style={({ pressed }) => ({
                          width: "48%",
                          flexGrow: 1,
                          flexBasis: "45%",
                          maxWidth: "50%",
                          borderRadius: 16,
                          overflow: "hidden",
                          borderWidth: 1,
                          borderColor: checked ? colors.primary : colors.border,
                          backgroundColor: colors.white,
                          opacity: disabled ? 0.5 : pressed ? 0.75 : 1,
                        })}
                      >
                        <PrivateImage id={i.imageId} name={i.name} height={140} />
                        <Pressable
                          accessibilityRole="checkbox"
                          accessibilityLabel={i.name}
                          accessibilityState={{ checked, disabled }}
                          disabled={disabled}
                          onPress={(event) => {
                            event.stopPropagation();
                            toggle();
                          }}
                          style={{
                            minHeight: 44,
                            padding: 10,
                            flexDirection: "row",
                            gap: 6,
                            alignItems: "center",
                          }}
                        >
                          <Text style={{ color: checked ? colors.primary : colors.muted }}>
                            {checked ? "✓" : "○"}
                          </Text>
                          <Text style={[ui.text, { flex: 1 }]}>{i.name}</Text>
                        </Pressable>
                      </Pressable>
                    );
                  })}
                </View>
                <Pager
                  cursors={cursors}
                  next={picker.data?.nextCursor ?? null}
                  onChange={setCursors}
                  busy={picker.loading || op.busy}
                />
              </Page>
            </SafeAreaView>
          </Modal>
          {!!op.error && (
            <Card>
              <Text style={ui.error}>{op.error}</Text>
              <Button label="重新载入最新内容" onPress={reload} />
            </Card>
          )}
        </>
      )}
    </Page>
  );
}
