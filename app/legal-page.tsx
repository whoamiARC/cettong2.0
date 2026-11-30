import type { ReactNode } from "react";
import { SUPPORT_EMAIL } from "@/lib/site";

export default function LegalPage({ eyebrow, title, summary, children, updatedAt = "2026年8月31日" }: { eyebrow: string; title: string; summary: string; children: ReactNode; updatedAt?: string }) {
  return <div className="legal-shell">
    <header className="legal-topbar">
      <a className="legal-brand" href="/"><span>通</span><b>CET通</b></a>
      <a href="/">返回真题首页 →</a>
    </header>
    <main className="legal-document">
      <header>
        <span>{eyebrow}</span>
        <h1>{title}</h1>
        <p>{summary}</p>
        <small>更新日期：{updatedAt}</small>
      </header>
      <article>{children}</article>
      <footer>
        <b>还有疑问？</b>
        <p>请发送邮件至 <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>，并附上你的煜零科技账号用户名（原账号可填写邮箱）和问题截图；爱发电支持款问题请同时附订单号。</p>
        <nav><a href="/terms">用户协议</a><a href="/privacy">隐私政策</a><a href="/refund">支持与说明</a></nav>
      </footer>
    </main>
  </div>;
}
