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
import { Alert, Text, View } from "react-native";
import { Button } from "../../components/ui/button";
import { Card, Choice, Field, LoadState, Page, ui } from "../../components/ui/layout";
import { cursorQuery, Pager } from "../../components/ui/pager";
import { ApiError, errorMessage } from "../../data/api";
import { useFormExit } from "../../data/use-form-exit";
import { useOperation } from "../../data/use-operation";
import { useResource } from "../../data/use-resource";
import { type DraftImage, ImageEditor, uploadImages } from "../media/image-editor";
import { useWardrobeAccess } from "../wardrobe/access";
import { PrivateImage } from "../wardrobe/private-image";
import { Combination } from "./views";
export default function OutfitEditor() {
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
  const [season, setSeason] = useState("");
  const [scene, setScene] = useState("");
  const [scenes, setScenes] = useState<{ id: string; name: string }[]>([]);
  const params = new URLSearchParams({ category, q: query, limit: "30" });
  if (type) params.set("type", type);
  if (season) params.set("season", season);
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
    <Page title={id ? "编辑穿搭" : "创建穿搭"}>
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
          <ImageEditor
            onBusyChange={setMediaBusy}
            images={images}
            onChange={setImages}
            max={1}
            disabled={op.busy}
          />
          <Card>
            <Text style={ui.text}>已选 {selected.length} 件</Text>
            <Text style={ui.muted}>
              上装最多3件，下装／连体／鞋履各1件。完整状态由服务端判断，不完整可保存草稿。
            </Text>
            <Combination items={selected} />
            {selected.map((i) => (
              <Button
                key={i.id}
                label={`移除 ${i.name}`}
                disabled={op.busy}
                onPress={() => setSelected((rows) => rows.filter((x) => x.id !== i.id))}
              />
            ))}
          </Card>
          <Card>
            <Text style={ui.text}>按部位选择衣物</Text>
            <View style={ui.row}>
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
            </View>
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
            <Text style={ui.text}>季节</Text>
            <View style={ui.row}>
              {seasons.map((v) => (
                <Choice
                  key={v}
                  label={seasonLabels[v]}
                  selected={season === v}
                  disabled={op.busy}
                  onPress={() => {
                    setSeason(season === v ? "" : v);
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
                setSeason("");
                setScene("");
                setSearch("");
                setQuery("");
                setCursors([null]);
              }}
            />
            <Field label="搜索衣物" value={search} onChangeText={setSearch} maxLength={100} />
            <Button
              label="搜索"
              onPress={() => {
                setQuery(search.trim());
                setCursors([null]);
              }}
            />
            <LoadState loading={picker.loading} error={picker.error} retry={picker.reload} />
            {picker.data?.items.length === 0 && <Text style={ui.muted}>没有符合条件的衣物。</Text>}
            {picker.data?.items.map((i) => (
              <View key={i.id} style={{ gap: 8 }}>
                <PrivateImage id={i.imageId} name={i.name} height={100} />
                <Choice
                  label={i.name}
                  selected={selected.some((x) => x.id === i.id)}
                  disabled={
                    op.busy || (selected.length >= 40 && !selected.some((x) => x.id === i.id))
                  }
                  onPress={() =>
                    setSelected((rows) =>
                      rows.some((x) => x.id === i.id)
                        ? rows.filter((x) => x.id !== i.id)
                        : [...rows, { ...i, cleared: false }],
                    )
                  }
                />
              </View>
            ))}
            <Pager
              cursors={cursors}
              next={picker.data?.nextCursor ?? null}
              onChange={setCursors}
              busy={picker.loading || op.busy}
            />
          </Card>
          {!!op.error && (
            <Card>
              <Text style={ui.error}>{op.error}</Text>
              <Button label="重新载入最新内容" onPress={reload} />
            </Card>
          )}
          <Button
            label={op.busy ? "保存中…" : "保存穿搭（允许草稿）"}
            onPress={save}
            disabled={op.busy || mediaBusy}
          />
        </>
      )}
    </Page>
  );
}
