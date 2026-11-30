"use client";

import { useRef, useState } from "react";

type Message = {
  id: number;
  body: string;
  name: string;
  createdAt: number;
  adminHidden: number;
  pendingReports: number;
  totalReports: number;
  likes: number;
};
type Filter = "reported" | "all" | "hidden";
type Sort = "newest" | "popular";
type Action = "hide" | "restore";

export default function MessagesAdmin() {
  const token = useRef("");
  const [password, setPassword] = useState("");
  const [items, setItems] = useState<Message[] | null>(null);
  const [nextPage, setNextPage] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("reported");
  const [sort, setSort] = useState<Sort>("newest");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  function logout() {
    token.current = "";
    setPassword("");
    setItems(null);
    setNextPage(null);
    setFilter("reported");
    setSort("newest");
    setNotice("");
  }

  async function call(path = "", body?: { id: number; action: Action }) {
    const response = await fetch(`/api/admin/messages${path}`, {
      cache: "no-store",
      method: body ? "POST" : "GET",
      headers: { authorization: `Bearer ${token.current}`, ...(body ? { "content-type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await response.json().catch(() => ({})) as { error?: string; items?: Message[]; nextPage?: string | null };
    if (response.status === 401) logout();
    if (!response.ok) throw new Error(data.error || `请求失败（${response.status}）`);
    return data;
  }

  async function load(view: Filter, order: Sort, cursor?: string) {
    const params = new URLSearchParams({ filter: view, sort: order });
    if (cursor) params.set("cursor", cursor);
    const data = await call(`?${params}`);
    const page = data.items ?? [];
    setItems((previous) => {
      if (!cursor || !previous) return page;
      const loaded = new Set(previous.map((item) => item.id));
      return [...previous, ...page.filter((item) => !loaded.has(item.id))];
    });
    setFilter(view);
    setSort(order);
    setNextPage(data.nextPage ?? null);
  }

  async function run(operation: () => Promise<void>) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setNotice("");
    try {
      await operation();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "操作失败，请重试");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function moderate(id: number, action: Action, hidden: boolean) {
    await call("", { id, action });
    setItems((previous) => previous?.flatMap((item) => {
      if (item.id !== id) return [item];
      if (filter === "reported" || (filter === "hidden" && action === "restore")) return [];
      return [{ ...item, adminHidden: Number(action === "hide"), pendingReports: 0 }];
    }) ?? null);
    setNotice(action === "hide" ? "留言已从首页隐藏。" : hidden ? "留言已恢复展示。" : "举报已标记为处理完毕。");
  }

  return <main className="supporters-admin messages-admin">
    <nav className="admin-page-links" aria-label="管理后台"><a href="/admin/supporters">打赏管理</a><span aria-current="page">留言墙管理</span></nav>
    <h1>留言墙管理</h1>
    <p className="supporters-admin-hint">同一条留言收到 3 人举报会暂时下墙。你可以隐藏留言、恢复展示，或保留留言并标记举报已处理。</p>
    {items === null ? <form className="supporters-admin-login" onSubmit={(event) => {
      event.preventDefault();
      const value = password.trim();
      if (!value) return;
      void run(async () => { token.current = value; await load("reported", "newest"); setPassword(""); });
    }}>
      <input aria-label="管理口令" type="password" autoComplete="current-password" placeholder="与打赏管理使用同一口令" value={password} onChange={(event) => setPassword(event.target.value)} required />
      <button disabled={busy}>进入</button>
    </form> : <>
      <div className="supporters-admin-bar">
        <label>筛选留言 <select aria-label="筛选留言" value={filter} disabled={busy} onChange={(event) => {
          const view = event.target.value as Filter;
          void run(() => load(view, sort));
        }}><option value="reported">待处理举报</option><option value="all">全部留言</option><option value="hidden">已隐藏</option></select></label>
        <label>排序 <select aria-label="排序" value={sort} disabled={busy} onChange={(event) => {
          const order = event.target.value as Sort;
          void run(() => load(filter, order));
        }}><option value="newest">最新发布</option><option value="popular">点赞最多</option></select></label>
        <button className="ghost" disabled={busy} onClick={() => void run(() => load(filter, sort))}>刷新</button>
        <button className="ghost" disabled={busy} onClick={logout}>退出</button>
      </div>
      <ul className="supporters-admin-list" aria-busy={busy}>
        {items.map((item) => {
          const hidden = Boolean(item.adminHidden) || item.pendingReports >= 3;
          return <li key={item.id} className={hidden ? "status-hidden" : item.pendingReports ? "status-pending" : ""}>
            <div className="meta">
              <span className="badge">{item.adminHidden ? "管理员隐藏" : hidden ? "举报暂时下墙" : "展示中"}</span>
              <strong>{item.name || "CET通同学"}</strong>
              <small>发布于 <time dateTime={new Date(item.createdAt).toISOString()}>{new Date(item.createdAt).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" })}</time></small>
              <small>点赞 <strong>{item.likes}</strong></small>
              {item.totalReports > 0 ? <small>待处理 {item.pendingReports} · 累计举报 {item.totalReports}</small> : null}
            </div>
            <p className="admin-message-body">{item.body}</p>
            <div className="actions">
              {!item.adminHidden ? <button className="danger" disabled={busy} onClick={() => void run(() => moderate(item.id, "hide", hidden))}>隐藏留言</button> : null}
              {hidden || item.pendingReports > 0 ? <button disabled={busy} onClick={() => void run(() => moderate(item.id, "restore", hidden))}>{hidden ? "恢复展示" : "保留留言并处理举报"}</button> : null}
            </div>
          </li>;
        })}
        {!items.length ? <li className="empty">{filter === "reported" ? "没有待处理的举报。" : filter === "hidden" ? "没有隐藏的留言。" : "留言墙还没有留言。"}</li> : null}
      </ul>
      {nextPage ? <button className="ghost" disabled={busy} onClick={() => void run(() => load(filter, sort, nextPage))}>加载更多留言</button> : null}
    </>}
    {notice ? <p className="supporters-admin-notice" role="status">{notice}</p> : null}
  </main>;
}
