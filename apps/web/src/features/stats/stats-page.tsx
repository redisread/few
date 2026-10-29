import {
  categories,
  categoryLabels,
  garmentTypes,
  seasonLabels,
  seasons,
} from "@palette/api/garment-types";
import { dispositionLabels, dispositions } from "@palette/api/lifecycle";
import { type CountGroup, statsQuerySchema, type WardrobeStats } from "@palette/api/stats";
import { useState } from "react";
import { Link, type LoaderFunctionArgs, useLoaderData, useSearchParams } from "react-router";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { api } from "../../lib/http";
import { authenticated } from "../../navigation/loaders";
export const loader = ({ request }: LoaderFunctionArgs) =>
  authenticated(() => api<WardrobeStats>(`/stats${new URL(request.url).search}`));
function Distribution({
  title,
  rows,
  total,
}: {
  title: string;
  rows: CountGroup[];
  total: number;
}) {
  const [table, setTable] = useState(false);
  return (
    <section aria-label={title} className="rounded-2xl border bg-card p-5">
      <div className="panel-heading">
        <h2 className="text-lg font-semibold">{title}</h2>
        <div className="segmented">
          <Button
            size="sm"
            variant={table ? "ghost" : "default"}
            aria-pressed={!table}
            onClick={() => setTable(false)}
          >
            图表
          </Button>
          <Button
            size="sm"
            variant={table ? "default" : "ghost"}
            aria-pressed={table}
            onClick={() => setTable(true)}
          >
            表格
          </Button>
        </div>
      </div>
      {table ? (
        <table className="data-table">
          <thead>
            <tr>
              <th>分类</th>
              <th>数量</th>
              <th>占比</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>{row.name}</td>
                <td>{row.count} 件</td>
                <td>{total ? Math.round((row.count / total) * 100) : 0}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <>
          {title === "大类构成" && (
            <>
              <div className="category-stack" aria-hidden="true">
                {rows
                  .filter((row) => row.count)
                  .map((row, index) => (
                    <span
                      key={row.id}
                      style={{
                        flex: row.count,
                        background: [
                          "#83baa5",
                          "#91b7db",
                          "#edce80",
                          "#e6a898",
                          "#b6a2ce",
                          "#a5bb7a",
                        ][index],
                      }}
                    />
                  ))}
              </div>
              <div className="mini-tags">
                {rows.map((row) => (
                  <span key={row.id}>
                    {row.name} {row.count} · {total ? Math.round((row.count / total) * 100) : 0}%
                  </span>
                ))}
              </div>
            </>
          )}
          {title !== "大类构成" &&
            (rows.length ? (
              <ul className="space-y-4">
                {rows.map((row) => (
                  <li key={row.id}>
                    <div className="flex justify-between gap-3 mb-2">
                      <span className="break-words min-w-0">{row.name}</span>
                      <span className="shrink-0 tabular-nums">{row.count} 件</span>
                    </div>
                    <div className="h-2 rounded-full bg-muted" aria-hidden>
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{
                          width: `${total ? Math.min(100, (row.count / total) * 100) : 0}%`,
                        }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground">暂无数据</p>
            ))}
        </>
      )}
    </section>
  );
}
function rangeStart(days: number) {
  const date = new Date();
  date.setDate(date.getDate() - days + 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function Component() {
  const data = useLoaderData<typeof loader>();
  const [params, setParams] = useSearchParams();
  const [error, setError] = useState("");
  const seasonRows = data.current.bySeason.map((row) => ({
    ...row,
    name: seasons.includes(row.id as (typeof seasons)[number])
      ? seasonLabels[row.id as (typeof seasons)[number]]
      : row.name,
  }));
  const dispositionRows = data.clearances.byDisposition.map((row) => ({
    ...row,
    name: dispositions.includes(row.id as (typeof dispositions)[number])
      ? dispositionLabels[row.id as (typeof dispositions)[number]]
      : row.name,
  }));
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">KNOW YOUR WARDROBE</p>
          <h1>衣橱统计</h1>
          <p className="mt-2 text-muted-foreground">看清结构与投入，为下一次整理留一点依据。</p>
        </div>
      </div>
      <section aria-label="当前衣橱" className="metric-grid mb-6">
        {[
          ["在用衣物", data.current.count],
          ["穿搭总数", data.outfits.total],
          ["收藏穿搭", data.outfits.favorite],
          ["已清理", data.totalClearances],
        ].map(([label, count]) => (
          <div className="metric-card" key={label}>
            <h2>{label}</h2>
            <p>
              {count}
              <small>{label === "在用衣物" || label === "已清理" ? "件" : "套"}</small>
            </p>
          </div>
        ))}
      </section>
      {!data.current.count && (
        <div className="info-note">
          暂无在用衣物。
          <Link className="text-link" to="/items/new">
            去添加衣物
          </Link>
        </div>
      )}
      <div className="stats-stack">
        <Distribution
          title="大类构成"
          rows={categories.map((category) => ({
            id: category,
            name: categoryLabels[category],
            count: data.current.byType
              .filter(
                (row) => garmentTypes.find((type) => type.id === row.id)?.category === category,
              )
              .reduce((sum, row) => sum + row.count, 0),
          }))}
          total={data.current.count}
        />
        <Distribution
          title="类型数量 Top 8"
          rows={[...data.current.byType]
            .filter((row) => row.count > 0)
            .sort((a, b) => b.count - a.count)
            .slice(0, 8)}
          total={data.current.count}
        />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Distribution title="季节分布" rows={seasonRows} total={data.current.count} />
        <Distribution title="场景分布" rows={data.current.byScene} total={data.current.count} />
      </div>
      <p className="text-sm text-muted-foreground my-4">
        季节与场景支持多选，各项数量相加可能超过衣物总数。
      </p>
      <section aria-label="价格统计" className="rounded-2xl border p-5 my-6 bg-card">
        <h2 className="text-xl font-bold mb-4">价格统计</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {" "}
          <div className="rounded-2xl border p-5 bg-card">
            <h2>已录入价格总额</h2>
            <p className="text-3xl font-bold my-3">
              {data.current.totalPriceFen === null
                ? "暂无已填价格"
                : `¥${(data.current.totalPriceFen / 100).toFixed(2)}`}
            </p>
            <p className="text-sm text-muted-foreground">仅计算当前衣物，未填价格不当作零。</p>
          </div>
          <div className="rounded-2xl border p-5 bg-card">
            <h2>价格记录</h2>
            <p className="text-xl font-semibold my-3">
              {data.current.priceCoverage === null
                ? "暂无覆盖率"
                : `价格填写覆盖率 ${Math.round(data.current.priceCoverage * 100)}%`}
            </p>
            <p>
              {data.current.pricedCount} / {data.current.count} 件已填写
            </p>
          </div>
        </div>
        <progress
          className="price-meter"
          max={data.current.count || 1}
          value={data.current.pricedCount}
          aria-label="价格填写覆盖率"
        />
        <p className="text-sm">
          {data.current.count - data.current.pricedCount} 件未填写价格，不计为 0 元。
        </p>
      </section>
      <section aria-label="清理回顾" className="space-y-5">
        <div>
          <h2 className="text-2xl font-bold">清理回顾</h2>
          <p className="text-muted-foreground mt-2">
            统计当前已清理且未删除的衣物，恢复后会退出此统计。
          </p>
        </div>
        <div className="segmented">
          {[
            ["全部", 0],
            ["近30天", 30],
            ["近90天", 90],
          ].map(([label, days]) => (
            <Button
              key={label}
              variant={
                !params.has("to") &&
                (days ? params.get("from") === rangeStart(Number(days)) : !params.has("from"))
                  ? "default"
                  : "outline"
              }
              aria-pressed={
                !params.has("to") &&
                (days ? params.get("from") === rangeStart(Number(days)) : !params.has("from"))
              }
              onClick={() => {
                if (!days) setParams({});
                else {
                  const date = new Date();
                  date.setDate(date.getDate() - Number(days) + 1);
                  const from = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
                  setParams({ from });
                }
              }}
            >
              {label}
            </Button>
          ))}
        </div>
        <details>
          <summary className="text-sm cursor-pointer">自定义清理日期</summary>
          <form
            className="flex flex-wrap gap-4 items-end"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              const input = {
                ...(form.get("from") ? { from: String(form.get("from")) } : {}),
                ...(form.get("to") ? { to: String(form.get("to")) } : {}),
              };
              const parsed = statsQuerySchema.safeParse(input);
              if (!parsed.success) {
                setError("请检查清理起止日期，开始日期不能晚于结束日期。");
                return;
              }
              setError("");
              setParams(parsed.data);
            }}
          >
            <label htmlFor="stats-from">
              清理开始日期
              <Input
                id="stats-from"
                name="from"
                type="date"
                key={params.get("from")}
                defaultValue={params.get("from") ?? ""}
              />
            </label>
            <label htmlFor="stats-to">
              清理结束日期
              <Input
                id="stats-to"
                name="to"
                type="date"
                key={params.get("to")}
                defaultValue={params.get("to") ?? ""}
              />
            </label>
            <Button type="submit">筛选清理日期</Button>
          </form>
        </details>
        {error && (
          <p role="alert" className="feedback-error">
            {error}
          </p>
        )}
        <output aria-label="当前清理数量" className="block text-3xl font-bold">
          {data.clearances.count} 件
        </output>
        <div className="grid gap-4 md:grid-cols-2">
          <Distribution
            title="清理类型"
            rows={data.clearances.byType}
            total={data.clearances.count}
          />
          <Distribution title="清理去向" rows={dispositionRows} total={data.clearances.count} />
        </div>
      </section>
      <section aria-label="穿搭概览" className="rounded-2xl border p-5 my-8 bg-card">
        <h2 className="text-xl font-semibold">穿搭概览</h2>
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-5 mt-5">
          {[
            ["有效", data.outfits.valid],
            ["失效", data.outfits.invalid],
            ["草稿", data.outfits.draft],
            ["收藏", data.outfits.favorite],
          ].map(([label, count]) => (
            <div key={label}>
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="text-3xl font-bold mt-2">{count}</dd>
            </div>
          ))}
        </dl>
        <p className="text-sm text-muted-foreground mt-5">收藏包含失效穿搭，已删除内容不计入。</p>
      </section>
    </>
  );
}
