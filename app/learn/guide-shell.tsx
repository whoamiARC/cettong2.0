import type { ReactNode } from "react";

const guides = [
  { href: "/learn/reading", label: "仔细阅读：从定位到排除" },
  { href: "/learn/listening", label: "听力：用转折和因果记笔记" },
  { href: "/learn/vocabulary", label: "背词：把词义放回句子" },
];

export function GuideShell({ eyebrow, title, summary, children }: { eyebrow: string; title: string; summary: string; children: ReactNode }) {
  return <div className="learn-page">
    <header className="learn-topbar"><a className="learn-brand" href="/">CET<span>通</span></a><nav aria-label="学习指南导航"><a href="/learn">学习指南</a><a href="/practice">原创刷题</a><a href="/vocabulary">背词</a><a href="/materials">真题资料</a></nav></header>
    <main className="learn-container">
      <div className="learn-breadcrumb"><a href="/">首页</a><span aria-hidden="true">/</span><a href="/learn">学习指南</a><span aria-hidden="true">/</span><span>{title}</span></div>
      <article className="learn-article"><header className="learn-article-head"><span>{eyebrow}</span><h1>{title}</h1><p>{summary}</p><small>由 CET通 整理的原创学习示例；不是官方真题，也不保证考试成绩。</small></header>{children}</article>
      <aside className="learn-more"><h2>继续学习</h2><nav aria-label="其他学习指南">{guides.map((guide) => <a key={guide.href} href={guide.href}>{guide.label}<span aria-hidden="true">→</span></a>)}</nav></aside>
    </main>
    <footer className="learn-footer"><span>CET通 · 独立的四六级学习工具</span><nav aria-label="网站说明"><a href="/terms">用户协议</a><a href="/privacy">隐私政策</a><a href="/refund">支持与说明</a></nav></footer>
  </div>;
}
