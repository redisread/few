import {
  categories,
  categoryLabels,
  garmentTypes,
  seasonLabels,
  seasons,
} from "@palette/api/garment-types";
import { bootstrapSchema, itemResponseSchema } from "@palette/api/item-contracts";
import { type ItemInput, itemInputSchema } from "@palette/api/item-input";
import {
  createdSchema,
  mutationSchema,
  sceneCreatedSchema,
  typePlanSchema,
} from "@palette/api/responses";
import type { TypeChangePlan, TypeResolution } from "@palette/api/type-changes";
import { router, useLocalSearchParams } from "expo-router";
import { type ComponentRef, type ReactNode, useEffect, useRef, useState } from "react";
import { Alert, type ScrollView, Text, View } from "react-native";
import { Button } from "../../components/ui/button";
import { Card, Choice, Field, LoadState, Page, Section, ui } from "../../components/ui/layout";
import { ApiError, errorMessage } from "../../data/api";
import { useFormExit } from "../../data/use-form-exit";
import { type DraftImage, ImageEditor, uploadImages } from "../media/image-editor";
import { priceToFen } from "../media/limits";
import { useWardrobeAccess } from "./access";
import { createFieldNavigator, isOptionalField } from "./form-navigation";
export default function ItemEditor() {
  const [optionalExpanded, setOptionalExpanded] = useState(false);
  const [fieldError, setFieldError] = useState<{ field: string; message: string } | null>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const contentRef = useRef<ComponentRef<typeof View>>(null);
  const contentY = useRef(0);
  const anchors = useRef(new Map<string, ComponentRef<typeof View>>());
  const [navigator] = useState(() =>
    createFieldNavigator(
      (field, done) => {
        const anchor = anchors.current.get(field);
        const content = contentRef.current;
        if (anchor && content) anchor.measureLayout(content, (_x, y) => done(contentY.current + y));
      },
      (y) => scrollRef.current?.scrollTo({ y, animated: true }),
    ),
  );
  function locate(field: string, message?: string) {
    if (isOptionalField(field)) setOptionalExpanded(true);
    if (message) setFieldError({ field, message });
    navigator.request(field);
  }
  function anchor(field: string, children: ReactNode) {
    return (
      <View
        key={field}
        collapsable={false}
        ref={(view) => {
          if (view) anchors.current.set(field, view);
          else anchors.current.delete(field);
        }}
        onLayout={navigator.layout}
        style={{ gap: 6 }}
      >
        {children}
        {fieldError?.field === field && (
          <Text accessibilityRole="alert" style={ui.error}>
            {fieldError.message}
          </Text>
        )}
      </View>
    );
  }
  const [mediaBusy, setMediaBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const { id } = useLocalSearchParams<{ id?: string }>();
  const editing = !!id;
  const { api, refreshAuth } = useWardrobeAccess();
  const [form, setForm] = useState<ItemInput>({
    ...itemInputSchema.parse({ name: "新衣物", typeId: "top_tshirt" }),
    name: "",
  });
  const [price, setPrice] = useState("");
  const [images, setImages] = useState<DraftImage[]>([]);
  const [sceneList, setScenes] = useState<{ id: string; name: string }[]>([]);
  const [sceneName, setSceneName] = useState("");
  const [revision, setRevision] = useState(0);
  const originalType = useRef("");
  const [plan, setPlan] = useState<TypeChangePlan | null>(null);
  const [resolutions, setResolutions] = useState<TypeResolution[]>([]);
  const [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const baseline = useRef("");
  const snapshot = JSON.stringify([form, price, images]);
  const finish = useFormExit(ready && snapshot !== baseline.current, busy || mediaBusy);
  const lock = useRef(false);
  const controller = useRef(new AbortController());
  const [attempt, setAttempt] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt 是确认放弃草稿后的重新读取信号。
  useEffect(() => {
    const c = new AbortController();
    controller.current = c;
    setReady(false);
    setFieldError(null);
    setLoading(true);
    setError("");
    void (async () => {
      const b = await api.request("/api/bootstrap", bootstrapSchema, {
        method: "POST",
        body: {},
        signal: c.signal,
      });
      const current = id
        ? (await api.request(`/api/items/${id}`, itemResponseSchema, { signal: c.signal })).item
        : null;
      if (c.signal.aborted) return;
      setScenes(b.scenes);
      setRevision(current?.revision ?? b.revision);
      if (current) {
        const { id: _, revision: __, createdAt: ___, updatedAt: ____, ...input } = current;
        setForm(input);
        setPrice(input.priceFen === null ? "" : (input.priceFen / 100).toFixed(2));
        setImages(input.imageIds.map((id) => ({ key: id, id })));
        originalType.current = input.typeId;
        baseline.current = JSON.stringify([
          input,
          input.priceFen === null ? "" : (input.priceFen / 100).toFixed(2),
          input.imageIds.map((id) => ({ key: id, id })),
        ]);
      } else {
        const initial = {
          ...itemInputSchema.parse({ name: "新衣物", typeId: "top_tshirt" }),
          name: "",
        };
        setForm(initial);
        setPrice("");
        setImages([]);
        originalType.current = "";
        baseline.current = JSON.stringify([initial, "", []]);
      }
      setPlan(null);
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
  function change<K extends keyof ItemInput>(key: K, value: ItemInput[K]) {
    setForm((f) => ({ ...f, [key]: value }));
    setFieldError((current) => (current?.field === key ? null : current));
    if (key === "typeId") setPlan(null);
  }
  async function perform(action: () => Promise<void>) {
    if (lock.current || mediaBusy) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) refreshAuth();
      if (!controller.current.signal.aborted)
        setError(
          e instanceof ApiError ? errorMessage(e) : e instanceof Error ? e.message : "保存失败",
        );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function save() {
    void perform(async () => {
      setFieldError(null);
      let priceFen: number | null;
      try {
        priceFen = priceToFen(price);
      } catch (e) {
        locate("priceFen", e instanceof Error ? e.message : "请检查价格");
        return;
      }
      const parsed = itemInputSchema.safeParse({
        ...form,
        priceFen,
        imageIds: [],
      });
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        const field = String(issue?.path[0] ?? "name");
        const message =
          field === "purchasedOn"
            ? "请输入有效日期，如 2026-11-01"
            : field === "colorHex"
              ? "请输入六位颜色色值，如 #FFFFFF"
              : (issue?.message ?? "请检查内容");
        locate(field, message);
        return;
      }
      if (editing && form.typeId !== originalType.current && !plan) {
        const preview = await api.request(
          `/api/items/${id}/type-change?typeId=${form.typeId}`,
          typePlanSchema,
          { signal: controller.current.signal },
        );
        if (preview.revision !== revision)
          throw new ApiError("衣橱已变化，请重新载入最新内容后修改。", 409);
        if (preview.outfits.length) {
          setPlan(preview);
          locate("typeConflict");
          setResolutions(
            preview.outfits.map((o) => ({ outfitId: o.id, keepItemIds: o.items.map((i) => i.id) })),
          );
          return;
        }
      }
      const imageIds = await uploadImages(
        api,
        images,
        (key, id) => setImages((prev) => prev.map((i) => (i.key === key ? { ...i, id } : i))),
        controller.current.signal,
      );
      const body = {
        revision,
        item: { ...parsed.data, imageIds },
        ...(plan ? { resolutions } : {}),
      };
      if (id) {
        await api.request(`/api/items/${id}`, mutationSchema, {
          method: "PATCH",
          body,
          signal: controller.current.signal,
        });
        finish(() => router.dismissTo({ pathname: "/items/[id]", params: { id } }));
      } else {
        const result = await api.request("/api/items", createdSchema, {
          method: "POST",
          body,
          signal: controller.current.signal,
        });
        finish(() => router.replace({ pathname: "/items/[id]", params: { id: result.id } }));
      }
    });
  }
  function addScene() {
    void perform(async () => {
      const name = sceneName.trim();
      if (!name || name.length > 40) {
        locate("sceneIds", "场景名称需1–40字");
        return;
      }
      const result = await api.request("/api/scenes", sceneCreatedSchema, {
        method: "POST",
        body: { name, revision },
        signal: controller.current.signal,
      });
      setRevision(result.revision);
      setScenes((s) => [...s, { id: result.id, name }]);
      change("sceneIds", [...form.sceneIds, result.id]);
      setSceneName("");
    });
  }
  const reload = () =>
    Alert.alert("重新载入", "将放弃未保存的字段修改，重新读取最新衣物。", [
      { text: "取消", style: "cancel" },
      { text: "重新载入", onPress: () => setAttempt((v) => v + 1) },
    ]);
  return (
    <Page
      scrollRef={scrollRef}
      footer={
        ready ? (
          <View style={{ gap: 8 }}>
            {!!error && (
              <Text accessibilityRole="alert" style={ui.error}>
                {error}
              </Text>
            )}
            <Button
              variant="primary"
              label={busy ? "保存中…" : plan ? "确认并一键保存" : "保存衣物"}
              onPress={save}
              disabled={busy || mediaBusy}
            />
          </View>
        ) : undefined
      }
    >
      <LoadState loading={loading} error={ready ? "" : error} retry={reload} />
      {ready && !!error && (
        <Button label="重新载入最新内容" onPress={reload} disabled={busy || mediaBusy} />
      )}
      {ready && (
        <View
          ref={contentRef}
          collapsable={false}
          style={{ gap: 18 }}
          onLayout={(event) => {
            contentY.current = event.nativeEvent.layout.y;
            navigator.layout();
          }}
        >
          <ImageEditor
            onBusyChange={setMediaBusy}
            images={images}
            onChange={setImages}
            disabled={busy}
          />
          {anchor(
            "name",
            <Field
              label="衣物名称（必填）"
              value={form.name}
              onChangeText={(v) => change("name", v)}
              maxLength={100}
              editable={!busy}
            />,
          )}
          {anchor(
            "typeId",
            <Card>
              <Text style={ui.text}>衣物类型</Text>
              <View style={ui.row}>
                {categories.map((category) => (
                  <Choice
                    key={category}
                    label={categoryLabels[category]}
                    disabled={busy}
                    selected={garmentTypes.find((t) => t.id === form.typeId)?.category === category}
                    onPress={() => {
                      const first = garmentTypes.find((t) => t.category === category);
                      if (first) change("typeId", first.id);
                    }}
                  />
                ))}
              </View>
              <View style={ui.row}>
                {garmentTypes
                  .filter(
                    (t) => t.category === garmentTypes.find((t) => t.id === form.typeId)?.category,
                  )
                  .map((t) => (
                    <Choice
                      key={t.id}
                      label={t.name}
                      selected={form.typeId === t.id}
                      disabled={busy}
                      onPress={() => change("typeId", t.id)}
                    />
                  ))}
              </View>
            </Card>,
          )}
          {anchor(
            "colorName",
            <Field
              label="颜色名称"
              value={form.colorName ?? ""}
              onChangeText={(v) => change("colorName", v)}
              maxLength={40}
              editable={!busy}
            />,
          )}
          {anchor(
            "colorHex",
            <Field
              label="颜色色值（可选，如 #FFFFFF）"
              value={form.colorHex ?? ""}
              onChangeText={(v) => change("colorHex", v || null)}
              maxLength={7}
              editable={!busy}
            />,
          )}
          <Section
            title="更多信息（选填）"
            expanded={optionalExpanded}
            onToggle={() => setOptionalExpanded((value) => !value)}
          >
            {anchor(
              "brand",
              <Field
                label="品牌"
                value={form.brand ?? ""}
                onChangeText={(v) => change("brand", v)}
                maxLength={100}
                editable={!busy}
              />,
            )}
            {anchor(
              "seasons",
              <Card>
                <Text style={ui.text}>季节（可多选）</Text>
                <View style={ui.row}>
                  {seasons.map((s) => (
                    <Choice
                      key={s}
                      label={seasonLabels[s]}
                      selected={form.seasons.includes(s)}
                      disabled={busy}
                      onPress={() =>
                        change(
                          "seasons",
                          form.seasons.includes(s)
                            ? form.seasons.filter((x) => x !== s)
                            : [...form.seasons, s],
                        )
                      }
                    />
                  ))}
                </View>
              </Card>,
            )}
            {anchor(
              "sceneIds",
              <Card>
                <Text style={ui.text}>场景（可多选）</Text>
                <View style={ui.row}>
                  {sceneList.map((s) => (
                    <Choice
                      key={s.id}
                      label={s.name}
                      selected={form.sceneIds.includes(s.id)}
                      disabled={busy}
                      onPress={() =>
                        change(
                          "sceneIds",
                          form.sceneIds.includes(s.id)
                            ? form.sceneIds.filter((x) => x !== s.id)
                            : [...form.sceneIds, s.id],
                        )
                      }
                    />
                  ))}
                </View>
                <Field
                  label="新场景"
                  value={sceneName}
                  onChangeText={setSceneName}
                  maxLength={40}
                  editable={!busy}
                />
                <Button
                  variant="ghost"
                  label="添加场景"
                  onPress={addScene}
                  disabled={busy || !sceneName.trim()}
                />
              </Card>,
            )}
            {anchor(
              "priceFen",
              <Field
                label="购买价格（元）"
                value={price}
                onChangeText={(value) => {
                  setPrice(value);
                  setFieldError((current) => (current?.field === "priceFen" ? null : current));
                }}
                keyboardType="decimal-pad"
                editable={!busy}
              />,
            )}
            {anchor(
              "purchasedOn",
              <Field
                label="购入日期（YYYY-MM-DD）"
                value={form.purchasedOn ?? ""}
                onChangeText={(v) => change("purchasedOn", v || null)}
                maxLength={10}
                editable={!busy}
              />,
            )}
            {anchor(
              "notes",
              <Field
                label="备注"
                value={form.notes ?? ""}
                onChangeText={(v) => change("notes", v)}
                multiline
                editable={!busy}
              />,
            )}
          </Section>
          {plan &&
            anchor(
              "typeConflict",
              <Card>
                <Text style={ui.text}>确认所有受影响穿搭</Text>
                <Text style={ui.muted}>
                  移出组合的衣物仍保留在衣橱。请在超出部位数量时取消勾选多余单品，然后一键保存。
                </Text>
                {plan.outfits.map((o) => (
                  <View key={o.id} style={{ gap: 10 }}>
                    <Text style={ui.text}>
                      {o.name}
                      {o.deleted ? "（回收站）" : ""}
                    </Text>
                    {o.conflicts.map((c) => (
                      <Text key={c.category} style={ui.error}>
                        {c.label} 最多{c.limit}件
                      </Text>
                    ))}
                    {o.items.map((i) => {
                      const row = resolutions.find((r) => r.outfitId === o.id);
                      return (
                        <Choice
                          key={i.id}
                          label={`${categoryLabels[i.category]} · ${i.name}`}
                          selected={row?.keepItemIds.includes(i.id) ?? false}
                          disabled={busy}
                          onPress={() =>
                            setResolutions((rows) =>
                              rows.map((r) =>
                                r.outfitId === o.id
                                  ? {
                                      ...r,
                                      keepItemIds: r.keepItemIds.includes(i.id)
                                        ? r.keepItemIds.filter((x) => x !== i.id)
                                        : [...r.keepItemIds, i.id],
                                    }
                                  : r,
                              ),
                            )
                          }
                        />
                      );
                    })}
                  </View>
                ))}
              </Card>,
            )}
        </View>
      )}
    </Page>
  );
}
