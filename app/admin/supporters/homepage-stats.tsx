"use client";

import { useEffect, useState } from "react";
import type { HomepageStats } from "@/lib/homepage-stats";

function clickRate(viewed: number, clicked: number) {
  return viewed ? new Intl.NumberFormat("zh-CN", { style: "percent", maximumFractionDigits: 1 }).format(clicked / viewed) : "—";
}

function formatAmount(fen: number) {
  return new Intl.NumberFormat("zh-CN", { style: "currency", currency: "CNY" }).format(fen / 100);
}

export default function HomepageStatsPanel({ token }: { token: string }) {
  const [stats, setStats] = useState<HomepageStats | null>(null);
  const [error, setError] = useState(false);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/admin/homepage-stats", {
      headers: { authorization: `Bearer ${token}` },
      cache: "no-store",
      signal: controller.signal,
    }).then(async (response) => {
      if (!response.ok) throw new Error("统计暂不可用");
      const data = await response.json() as HomepageStats;
      if (!controller.signal.aborted) {
        setStats(data);
        setError(false);
      }
    }).catch(() => {
      if (!controller.signal.aborted) setError(true);
    });
    return () => controller.abort();
  }, [token, refresh]);

  const today = stats?.days[0];
  return <>
    <section className="admin-metrics" aria-labelledby="homepage-stats-title">
      <header>
        <h2 id="homepage-stats-title">首页入口统计</h2>
        <button type="button" className="ghost" onClick={() => setRefresh((value) => value + 1)}>刷新统计</button>
      </header>
      {error ? <p role="status">统计加载失败，请刷新重试。</p> : null}
      {!today && !error ? <p role="status">正在读取统计…</p> : null}
      {today ? <>
        <dl className="admin-metrics-cards">
          <div><dt>今日打赏卡曝光</dt><dd>{today.supportSeen}</dd></div>
          <div><dt>今日打赏点击</dt><dd>{today.supportClicked}</dd></div>
          <div><dt>今日打赏点击率</dt><dd>{clickRate(today.supportSeen, today.supportClicked)}</dd></div>
          <div><dt>今日 QQ 复制成功</dt><dd>{today.qqCopied}</dd></div>
        </dl>
        <p>北京时间，同一浏览器每项每天计一次。打赏卡至少一半进入屏幕满 1 秒，或直接点击打赏，即计为曝光。QQ 只计首页按钮成功复制。</p>
        <table>
          <caption>最近 7 天</caption>
          <thead><tr><th scope="col">日期</th><th scope="col">曝光</th><th scope="col">打赏点击</th><th scope="col">点击率</th><th scope="col">QQ 复制</th></tr></thead>
          <tbody>{stats.days.map((row) => <tr key={row.day}>
            <th scope="row">{row.day.slice(5)}</th><td>{row.supportSeen}</td><td>{row.supportClicked}</td><td>{clickRate(row.supportSeen, row.supportClicked)}</td><td>{row.qqCopied}</td>
          </tr>)}</tbody>
        </table>
        <p>从新版上线起采集。</p>
      </> : null}
    </section>
    {stats ? <section className="admin-metrics" aria-labelledby="afdian-payments-title">
      <h2 id="afdian-payments-title">爱发电实付订单</h2>
      <dl className="admin-metrics-cards payment-metrics-cards">
        <div><dt>今日已同步</dt><dd>{stats.payments.todayOrders} 笔 · {formatAmount(stats.payments.todayAmountFen)}</dd></div>
        <div><dt>最近 7 天已同步</dt><dd>{stats.payments.recentOrders} 笔 · {formatAmount(stats.payments.recentAmountFen)}</dd></div>
      </dl>
      <p>汇总后台已同步的爱发电实付记录，可能含历史商品订单。爱发电订单独立统计，暂无法判断来自首页或站外。金额为实付金额，到账金额以爱发电结算为准。</p>
    </section> : null}
  </>;
}
