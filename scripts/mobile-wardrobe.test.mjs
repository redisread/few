import assert from "node:assert/strict";
import test from "node:test";
import { initialListState, reduceList } from "../apps/mobile/src/features/wardrobe/list-state.ts";
import { createWardrobeReader } from "../apps/mobile/src/features/wardrobe/reader.ts";

const empty = { items: [], totalCount: 0, currentCount: 0, revision: 1, nextCursor: null };
test("读取显式携带会话且不使用系统Cookie，响应必须通过契约", async () => {
  const requests = [];
  const reader = createWardrobeReader({
    baseURL: "https://palette.test",
    getCookie: async () => "test-cookie",
    fetch: async (url, init) => {
      requests.push({ url, init });
      return Response.json(empty);
    },
  });
  assert.deepEqual(await reader.list("白 衬衫", null, new AbortController().signal), empty);
  assert.equal(requests[0].init.credentials, "omit");
  assert.equal(requests[0].init.headers.Cookie, "test-cookie");
  assert.equal(new URL(requests[0].url).searchParams.get("q"), "白 衬衫");
  const bad = createWardrobeReader({
    baseURL: "https://palette.test",
    getCookie: async () => "test-cookie",
    fetch: async () => Response.json({ items: [] }),
  });
  await assert.rejects(() => bad.list("", null, new AbortController().signal), /数据格式/);
});
test("过期会话、取消和错误响应不会伪装成空衣橱", async () => {
  const reader = createWardrobeReader({
    baseURL: "https://palette.test",
    getCookie: async () => "",
    fetch: async () => {
      throw Error("must not fetch");
    },
  });
  await assert.rejects(
    () => reader.list("", null, new AbortController().signal),
    (error) => error.status === 401,
  );
  const aborted = new AbortController();
  aborted.abort();
  await assert.rejects(() => reader.list("", null, aborted.signal), { name: "AbortError" });
  const forbidden = createWardrobeReader({
    baseURL: "https://palette.test",
    getCookie: async () => "cookie",
    fetch: async () => new Response(null, { status: 403 }),
  });
  await assert.rejects(
    () => forbidden.list("", null, new AbortController().signal),
    (error) => error.status === 403,
  );
});
test("迟到旧搜索结果不能覆盖新查询，分页失败保留当前列表", () => {
  let state = reduceList(initialListState, { type: "start", id: 1, query: "旧", append: false });
  state = reduceList(state, { type: "start", id: 2, query: "新", append: false });
  const pending = state;
  assert.equal(reduceList(state, { type: "success", id: 1, data: empty, append: false }), pending);
  state = reduceList(state, {
    type: "success",
    id: 2,
    data: { ...empty, nextCursor: "next" },
    append: false,
  });
  state = reduceList(state, { type: "start", id: 3, query: "新", append: true });
  state = reduceList(state, { type: "failure", id: 3, message: "网络中断" });
  assert.equal(state.data.nextCursor, "next");
  assert.equal(state.error, "网络中断");
});
test("刷新替换旧页，翻页遇到版本变化要求刷新避免混合快照", () => {
  let state = { ...initialListState, data: empty };
  state = reduceList(state, { type: "start", id: 1, query: "", append: true });
  state = reduceList(state, {
    type: "success",
    id: 1,
    data: { ...empty, revision: 2 },
    append: true,
  });
  assert.match(state.error, /刷新/);
  assert.equal(state.data.revision, 1);
  state = reduceList(state, { type: "start", id: 2, query: "", append: false });
  state = reduceList(state, {
    type: "success",
    id: 2,
    data: { ...empty, revision: 2 },
    append: false,
  });
  assert.equal(state.data.revision, 2);
});
test("图片URL按账号隔离且仅允许内部资产ID", () => {
  const reader = createWardrobeReader({
    baseURL: "https://palette.test",
    getCookie: async () => "cookie",
  });
  const id = "5d5c755f-60f8-4aa2-bd42-e2ad08d362d7";
  assert.notEqual(reader.imageURL(id, "owner-a"), reader.imageURL(id, "owner-b"));
  assert.throws(() => reader.imageURL("https://attacker.test", "owner"));
});

test("筛选跨页保留，不能通过筛选覆写分页大小或任意参数", async () => {
  let requested;
  const reader = createWardrobeReader({
    baseURL: "https://palette.test",
    getCookie: async () => "cookie",
    fetch: async (url) => {
      requested = new URL(url);
      return Response.json(empty);
    },
  });
  await reader.list(
    "白色",
    "next",
    new AbortController().signal,
    "category=top&type=top_tshirt&season=spring%2Cautumn&scene=scene&limit=999",
  );
  assert.equal(requested.searchParams.get("category"), "top");
  assert.equal(requested.searchParams.get("season"), "spring,autumn");
  assert.equal(requested.searchParams.get("cursor"), "next");
  assert.equal(requested.searchParams.get("limit"), "30");
});

test("后台加载不拉开列表，只有主动刷新显示下拉状态，旧请求不能结束新刷新", () => {
  let state = reduceList(initialListState, { type: "start", id: 1, query: "", append: false });
  assert.equal(state.refreshing, false);
  state = reduceList(state, { type: "start", id: 2, query: "", append: false, refreshing: true });
  assert.equal(state.refreshing, true);
  assert.equal(reduceList(state, { type: "failure", id: 1, message: "旧失败" }).refreshing, true);
  state = reduceList(state, { type: "success", id: 2, data: empty, append: false });
  assert.equal(state.refreshing, false);
  state = reduceList(state, { type: "start", id: 3, query: "", append: false, refreshing: true });
  state = reduceList(state, { type: "failure", id: 3, message: "网络中断" });
  assert.equal(state.refreshing, false);
});

test("快速分类切换清除旧类型，全部与再次点击取消保持一致", async () => {
  const { reduceTypeFilter } = await import(
    "../apps/mobile/src/features/wardrobe/type-filter-state.ts"
  );
  let state = { category: "top", typeId: "top_shirt" };
  state = reduceTypeFilter(state, { category: "bottom" });
  assert.deepEqual(state, { category: "bottom", typeId: "" });
  state = reduceTypeFilter(state, { typeId: "bottom_trousers" });
  assert.deepEqual(state, { category: "bottom", typeId: "bottom_trousers" });
  state = reduceTypeFilter(state, { typeId: "bottom_trousers" });
  assert.deepEqual(state, { category: "bottom", typeId: "" });
  state = reduceTypeFilter(state, { typeId: "bottom_shorts" });
  state = reduceTypeFilter(state, { typeId: "" });
  assert.deepEqual(state, { category: "bottom", typeId: "" });
  assert.deepEqual(reduceTypeFilter(state, { category: "bottom" }), { category: "", typeId: "" });
  assert.deepEqual(reduceTypeFilter(state, { category: "" }), { category: "", typeId: "" });
});
