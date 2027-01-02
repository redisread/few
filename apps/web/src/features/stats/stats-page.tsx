import {
  categories,
  categoryLabels,
  garmentTypes,
  seasonLabels,
  seasons,
} from "@few/api/garment-types";
import { dispositionLabels, dispositions } from "@few/api/lifecycle";
import type { CountGroup, WardrobeStats } from "@few/api/stats";
import { useState } from "react";
import { Link, useLoaderData } from "react-router";
import { Button } from "../../components/ui/button";
import { api } from "../../lib/http";
import { authenticated } from "../../navigation/loaders";

type StatsTab = "overview" | "clearances";

export const loader = () => authenticated(() => api<WardrobeStats>("/stats"));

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

export function Component() {
  const data = useLoaderData<typeof loader>();
  const [tab, setTab] = useState<StatsTab>("overview");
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

  const tabs: { id: StatsTab; label: string }[] = [
    { id: "overview", label: "衣橱概览" },
    { id: "clearances", label: "清理回顾" },
  ];

  return (
    <>
      <h1 className="sr-only">衣橱统计</h1>
      <div
        role="tablist"
        aria-label="统计分类"
        className="inline-flex w-full sm:w-auto items-center gap-1 rounded-full border bg-muted p-1 mb-6"
      >
        {tabs.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              id={`stats-tab-${item.id}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={`stats-panel-${item.id}`}
              onClick={() => setTab(item.id)}
              className={
                active
                  ? "flex-1 sm:flex-initial min-h-9 rounded-full bg-card px-5 py-1.5 text-sm font-semibold text-foreground shadow-sm transition-colors"
                  : "flex-1 sm:flex-initial min-h-9 rounded-full px-5 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
              }
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === "overview" ? (
        <div
          id="stats-panel-overview"
          role="tabpanel"
          aria-labelledby="stats-tab-overview"
          className="space-y-6"
        >
          <section aria-label="当前衣橱" className="metric-grid">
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

          <section aria-label="价格统计" className="rounded-2xl border p-5 bg-card space-y-4">
            <h2 className="text-xl font-bold">价格统计</h2>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-2xl border p-5 bg-card">
                <h3 className="text-sm font-medium text-muted-foreground">已录入价格总额</h3>
                <p className="text-3xl font-bold mt-2 tabular-nums">
                  {data.current.totalPriceFen === null
                    ? "暂无已填价格"
                    : `¥${(data.current.totalPriceFen / 100).toFixed(2)}`}
                </p>
              </div>
              <div className="rounded-2xl border p-5 bg-card">
                <h3 className="text-sm font-medium text-muted-foreground">价格记录</h3>
                <p className="text-xl font-semibold mt-2 tabular-nums">
                  {data.current.priceCoverage === null
                    ? "暂无覆盖率"
                    : `覆盖率 ${Math.round(data.current.priceCoverage * 100)}%`}
                </p>
                <p className="text-sm text-muted-foreground mt-1 tabular-nums">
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
          </section>
        </div>
      ) : (
        <div
          id="stats-panel-clearances"
          role="tabpanel"
          aria-labelledby="stats-tab-clearances"
          className="space-y-6"
        >
          <section aria-label="清理回顾" className="space-y-5">
            <div className="rounded-2xl border bg-card p-5 flex items-baseline justify-between gap-4">
              <h2 className="text-base font-semibold text-muted-foreground">已清理总数</h2>
              <output aria-label="当前清理数量" className="text-3xl font-bold tabular-nums">
                {data.clearances.count}
                <small className="text-sm font-normal text-muted-foreground ml-1">件</small>
              </output>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <Distribution
                title="清理类型"
                rows={data.clearances.byType}
                total={data.clearances.count}
              />
              <Distribution title="清理去向" rows={dispositionRows} total={data.clearances.count} />
            </div>
          </section>
        </div>
      )}
    </>
  );
}
