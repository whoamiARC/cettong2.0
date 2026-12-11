"use client";

import { useEffect, useState } from "react";
import { examPackStart, examPackEnd, examPackUrl } from "./exam-pack";

const exams = [
  { name: "四级", hours: "09:00–11:20", start: Date.parse("2026-12-12T09:00:00+08:00"), end: Date.parse("2026-12-12T11:20:00+08:00") },
  { name: "六级", hours: "15:00–17:25", start: Date.parse("2026-12-12T15:00:00+08:00"), end: Date.parse("2026-12-12T17:25:00+08:00") },
];

const nextExamMonth = Date.parse("2027-06-01T00:00:00+08:00");
const dayMs = 86400000;

function countdown(exam: typeof exams[number], now: number | null) {
  if (now === null) return "";
  if (now >= exam.end) return "已结束";
  const before = now < exam.start;
  const seconds = Math.ceil(((before ? exam.start : exam.end) - now) / 1000);
  const days = Math.floor(seconds / 86400);
  const clock = [Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60]
    .map(part => String(part).padStart(2, "0")).join(":");
  return `${before ? "距开考" : "距结束"} ${days ? days + "天 " : ""}${clock}`;
}

export function ExamPackCard({ staticHomepage = false }: { staticHomepage?: boolean }) {
  const [now, setNow] = useState<number | null>(null);
  const [stock, setStock] = useState<number | null>(null);
  const active = now !== null && now >= examPackStart;
  useEffect(() => {
    let timer: number | undefined;
    function tick() {
      window.clearTimeout(timer);
      const time = Date.now();
      setNow(time);
      if (time < nextExamMonth && !document.hidden) {
        const delay = time < examPackStart ? examPackStart - time : time < examPackEnd ? 1000 - time % 1000 : dayMs - (time + 8 * 3600000) % dayMs;
        timer = window.setTimeout(tick, Math.min(delay, 2_147_483_647));
      }
    }
    tick();
    window.addEventListener("pageshow", tick);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pageshow", tick);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    let loading = false;
    async function refresh() {
      if (document.hidden || loading) return;
      loading = true;
      try {
        const response = await fetch(staticHomepage ? "https://www.cettong.com/api/exam-pack/stock" : "/api/exam-pack/stock", {
          credentials: "omit", signal: controller.signal,
        });
        const data = response.ok ? await response.json<{ remaining?: unknown }>() : null;
        const remaining = data?.remaining;
        if (!controller.signal.aborted) setStock(typeof remaining === "number" && Number.isSafeInteger(remaining) && remaining >= 0 ? remaining : null);
      } catch {
        if (!controller.signal.aborted) setStock(null);
      } finally { loading = false; }
    }
    void refresh();
    const interval = window.setInterval(refresh, 60000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [active, staticHomepage]);
  if (now === null ? staticHomepage : !active) return null;

  const limited = now !== null && now < examPackEnd;
  const daysToJune = now === null ? 0 : Math.max(0, Math.ceil((nextExamMonth - now) / dayMs));

  return <section data-limited={limited || undefined} id="exam-pack" className="home-appreciation exam-pack" aria-labelledby="exam-pack-title">
    <div className="home-appreciation-copy">
      <div className="exam-pack-date">{now === null ? "四六级笔试" : limited ? "12 月 12 日笔试 · 北京时间" : "2027 年上半年四六级笔试"}</div>
      <h2 id="exam-pack-title">{now === null || limited ? "紧急考前速通包" : "四六级复习速通包"}</h2>
      <p>含四六级考前预测卷{limited && <>，先到先得<span className="exam-pack-flames" aria-hidden="true">{"🔥".repeat(3 - Math.floor((now! - examPackStart) / dayMs))}</span></>}</p>
      {limited ? <div className="exam-schedule">{exams.map(exam => <div key={exam.name}><b>{exam.name}</b> <span>{exam.hours}</span> <span role="timer" aria-live="off">{countdown(exam, now)}</span></div>)}</div> : now !== null && <div className="exam-schedule"><b>{daysToJune ? `距 2027 年 6 月还有 ${daysToJune} 天` : "2027 年上半年考试季"}</b><span>具体笔试日期以中国教育考试网公告为准</span></div>}
    </div>
    {limited && <strong className="exam-pack-stamp">限时一天！</strong>}
    <div className="exam-pack-order">
      <a className="appreciation-action exam-pack-buy" href={examPackUrl} target="_blank" rel="noopener noreferrer">{stock === 0 ? "去爱发电查看" : "去爱发电获取"} <span aria-hidden="true">↗</span></a>
      <small className="exam-stock">{stock === null ? "库存以爱发电商品页为准" : stock === 0 ? "爱发电库存：已售罄" : `爱发电仅剩 ${stock} 份`}</small>
    </div>
  </section>;
}
