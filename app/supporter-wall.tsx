"use client";
import { useEffect, useState } from "react";

type Supporter = { name: string; message: string; month: string };

const SUPPORT_URL = "https://www.ifdian.net/a/iam_ARC";
const CONSENT_TIP = "打赏后昵称和留言经审核上墙 · 留言写「匿名」可匿名 · 写「不上墙」则不展示";

/** 首页顶部致谢墙：亮色滚动条 + “我也要上墙”。还没有人上墙时显示“虚位以待”。 */
export default function SupporterWall() {
  const [data, setData] = useState<{ count: number; items: Supporter[] } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/supporters", { signal: controller.signal })
      .then((response) => response.ok ? response.json() as Promise<{ count: number; items: Supporter[] }> : null)
      .then((value) => { if (value) setData(value); })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  const items = [
    ...(data?.items ?? []).map((item) => ({ ...item, tip: false })),
    { name: "", message: data?.items.length ? CONSENT_TIP : `虚位以待 · 第一位支持 CET通 的同学，名字会出现在这里 · ${CONSENT_TIP}`, month: "", tip: true },
  ];
  // 列表复制一份接在后面，滚到一半时无缝回到开头
  const loop = [...items, ...items];
  const seconds = Math.max(22, items.length * 7);

  return <section className="supporter-wall" aria-label={`致谢墙：感谢 ${data?.count ?? 0} 位同学支持 CET通`}>
    <header className="supporter-wall-head">
      <span className="supporter-wall-label"><i aria-hidden="true">♥</i>致谢墙</span>
      <p>{data?.count ? <>感谢 <b>{data.count}</b> 位同学支持 CET通</> : "感谢每一位支持 CET通 的同学"}</p>
      <a className="supporter-wall-cta" href={SUPPORT_URL} target="_blank" rel="noopener noreferrer">我也要上墙<span aria-hidden="true"> ♡</span></a>
    </header>
    <div className="supporter-wall-viewport">
      <ul className="supporter-wall-track" style={{ animationDuration: `${seconds}s` }}>
        {loop.map((item, index) => <li key={index} className={item.tip ? "tip" : undefined} aria-hidden={index >= items.length ? true : undefined}>
          {item.tip ? <span>{item.message}</span> : <><b>{item.name}</b><span>{item.message || "支持了 CET通"}</span>{item.month ? <small>{item.month}</small> : null}</>}
        </li>)}
      </ul>
    </div>
  </section>;
}
