"use client";
import { useCallback, useEffect, useState } from "react";
import HomepageStatsPanel from "./homepage-stats";

type Row = { id: string; source: string; display_name: string; message: string; raw_name: string; raw_remark: string; amount_fen: number; status: "pending" | "approved" | "hidden"; paid_at: number };
const TOKEN_KEY = "cettong-supporters-admin-token";
const STATUS_LABEL = { pending: "待审核", approved: "已上墙", hidden: "不展示" } as const;

export default function SupportersAdmin() {
  const [token, setToken] = useState("");
  const [input, setInput] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [manual, setManual] = useState({ name: "", message: "" });

  useEffect(() => { try { const saved = localStorage.getItem(TOKEN_KEY); if (saved) { setToken(saved); setInput(saved); } } catch { /* 无痕模式 */ } }, []);

  const call = useCallback(async (method: "GET" | "POST", body?: unknown) => {
    const response = await fetch("/api/admin/supporters", {
      method,
      headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await response.json().catch(() => ({})) as { error?: string; items?: Row[]; scanned?: number; added?: number };
    if (!response.ok) throw new Error(data.error || `请求失败（${response.status}）`);
    return data;
  }, [token]);

  const load = useCallback(async () => {
    if (!token) return;
    try { setRows((await call("GET")).items ?? []); setNotice(""); }
    catch (error) { setRows(null); setNotice(error instanceof Error ? error.message : "加载失败"); }
  }, [call, token]);

  useEffect(() => { void load(); }, [load]);

  async function run(body: unknown, success?: string) {
    setBusy(true);
    try { const data = await call("POST", body); if (success) setNotice(success.replace("{added}", String(data.added ?? 0)).replace("{scanned}", String(data.scanned ?? 0))); await load(); }
    catch (error) { setNotice(error instanceof Error ? error.message : "操作失败"); }
    finally { setBusy(false); }
  }

  function login() {
    const value = input.trim();
    try { localStorage.setItem(TOKEN_KEY, value); } catch { /* 忽略 */ }
    setToken(value);
  }

  const pending = rows?.filter((row) => row.status === "pending").length ?? 0;
  const approved = rows?.filter((row) => row.status === "approved").length ?? 0;

  return <main className="supporters-admin">
    <nav className="admin-page-links" aria-label="管理后台"><span aria-current="page">打赏管理</span><a href="/admin/messages">留言墙管理 →</a></nav>
    <h1>致谢墙管理</h1>
    <p className="supporters-admin-hint">爱发电新订单会自动进入「待审核」；点「上墙」后才会在首页显示。首页至少 3 位已上墙才会出现致谢墙。</p>
    {!rows ? <form onSubmit={(event) => { event.preventDefault(); login(); }} className="supporters-admin-login">
      <input type="password" placeholder="管理口令（CETTONG_ADMIN_TOKEN）" value={input} onChange={(event) => setInput(event.target.value)} autoComplete="current-password" />
      <button type="submit">进入</button>
    </form> : <>
      <div className="supporters-admin-bar">
        <span>待审核 <b>{pending}</b> · 已上墙 <b>{approved}</b> · 共 {rows.length}</span>
        <button disabled={busy} onClick={() => run({ action: "sync" }, "同步完成：检查了 {scanned} 笔订单，新增 {added} 位")}>从爱发电同步历史订单</button>
        <button className="ghost" onClick={() => { try { localStorage.removeItem(TOKEN_KEY); } catch { /* 忽略 */ } setToken(""); setInput(""); setRows(null); }}>退出</button>
      </div>
      <HomepageStatsPanel key={token} token={token} />
      <form className="supporters-admin-add" onSubmit={(event) => { event.preventDefault(); if (!manual.name.trim()) return; void run({ action: "add", ...manual }, "已手动添加并上墙"); setManual({ name: "", message: "" }); }}>
        <input placeholder="手动添加：昵称" value={manual.name} maxLength={16} onChange={(event) => setManual({ ...manual, name: event.target.value })} />
        <input placeholder="留言（可空，最多 40 字）" value={manual.message} maxLength={40} onChange={(event) => setManual({ ...manual, message: event.target.value })} />
        <button disabled={busy}>添加</button>
      </form>
      <ul className="supporters-admin-list">
        {rows.map((row) => <SupporterItem key={row.id} row={row} busy={busy} onSave={(patch, msg) => run({ action: "update", id: row.id, ...patch }, msg)} onDelete={() => { if (window.confirm(`删除「${row.display_name}」这条记录？`)) void run({ action: "delete", id: row.id }, "已删除"); }} />)}
        {!rows.length ? <li className="empty">还没有记录。点上面的「从爱发电同步历史订单」。</li> : null}
      </ul>
    </>}
    {notice ? <p className="supporters-admin-notice" role="status">{notice}</p> : null}
  </main>;
}

function SupporterItem({ row, busy, onSave, onDelete }: { row: Row; busy: boolean; onSave: (patch: Partial<Row> & { name?: string }, message: string) => void; onDelete: () => void }) {
  const [name, setName] = useState(row.display_name);
  const [message, setMessage] = useState(row.message);
  const dirty = name !== row.display_name || message !== row.message;
  return <li className={`status-${row.status}`}>
    <div className="meta">
      <span className="badge">{STATUS_LABEL[row.status]}</span>
      <small>{new Date(row.paid_at).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" })} · {row.source === "afdian" ? `爱发电 ¥${(row.amount_fen / 100).toFixed(2)}` : "手动添加"}{row.raw_name && row.raw_name !== row.display_name ? ` · 原昵称：${row.raw_name}` : ""}</small>
      {row.raw_remark ? <small>原留言：{row.raw_remark}</small> : null}
    </div>
    <div className="fields">
      <input value={name} maxLength={16} onChange={(event) => setName(event.target.value)} aria-label="展示昵称" />
      <input value={message} maxLength={40} placeholder="展示留言（可空）" onChange={(event) => setMessage(event.target.value)} aria-label="展示留言" />
    </div>
    <div className="actions">
      {dirty ? <button disabled={busy} onClick={() => onSave({ name, message }, "已保存")}>保存修改</button> : null}
      <button disabled={busy} onClick={() => setName("一位同学")} className="ghost">设为匿名</button>
      {row.status !== "approved" ? <button disabled={busy} onClick={() => onSave({ status: "approved", name, message }, "已上墙")}>上墙</button> : null}
      {row.status !== "hidden" ? <button disabled={busy} className="ghost" onClick={() => onSave({ status: "hidden" }, "已设为不展示")}>不展示</button> : null}
      <button disabled={busy} className="danger" onClick={onDelete}>删除</button>
    </div>
  </li>;
}
