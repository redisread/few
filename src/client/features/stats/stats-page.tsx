import { seasonLabels, seasons } from "@shared/garment-types";
import { dispositionLabels, dispositions } from "@shared/lifecycle";
import { type CountGroup, statsQuerySchema, type WardrobeStats } from "@shared/stats";
import { useState } from "react";
import { type LoaderFunctionArgs, useLoaderData, useSearchParams } from "react-router";
import { authenticated } from "@/app/loaders";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/http";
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
  return (
    <section aria-label={title} className="rounded-2xl border bg-card p-5">
      <h2 className="text-lg font-semibold mb-4">{title}</h2>
      {rows.length ? (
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
                  style={{ width: `${total ? Math.min(100, (row.count / total) * 100) : 0}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">暂无数据</p>
      )}
    </section>
  );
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
      <section aria-label="当前衣橱" className="grid gap-4 sm:grid-cols-3 mb-6">
        <div className="rounded-2xl border p-5 bg-primary/10">
          <h2>在用衣物</h2>
          <p className="text-4xl font-bold my-3">
            {data.current.count}
            <span className="text-base ml-2">件</span>
          </p>
          {!data.current.count && <p>暂无在用衣物</p>}
        </div>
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
      </section>
      <div className="grid gap-4 md:grid-cols-3">
        <Distribution title="衣物类型" rows={data.current.byType} total={data.current.count} />
        <Distribution title="季节分布" rows={seasonRows} total={data.current.count} />
        <Distribution title="场景分布" rows={data.current.byScene} total={data.current.count} />
      </div>
      <p className="text-sm text-muted-foreground my-4">
        季节与场景支持多选，各项数量相加可能超过衣物总数。
      </p>
      <section aria-label="穿搭概览" className="rounded-2xl border p-5 my-8 bg-card">
        <h2 className="text-xl font-semibold">穿搭概览</h2>
        <dl className="grid grid-cols-2 sm:grid-cols-5 gap-5 mt-5">
          {[
            ["全部", data.outfits.total],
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
      <section aria-label="清理回顾" className="space-y-5">
        <div>
          <h2 className="text-2xl font-bold">清理回顾</h2>
          <p className="text-muted-foreground mt-2">
            统计当前已清理且未删除的衣物，恢复后会退出此统计。
          </p>
        </div>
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
              defaultValue={params.get("from") ?? ""}
            />
          </label>
          <label htmlFor="stats-to">
            清理结束日期
            <Input id="stats-to" name="to" type="date" defaultValue={params.get("to") ?? ""} />
          </label>
          <Button type="submit">筛选清理日期</Button>
        </form>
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
    </>
  );
}
