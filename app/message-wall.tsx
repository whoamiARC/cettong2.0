"use client";
import { useCallback, useEffect, useRef, useState } from "react";

type Note = { id: number; body: string; color: string; category: string; createdAt: number; name: string; mine: number; reacted: number; reactions: number };
const categories = [{ id: "today", label: "今日小进步" }, { id: "wish", label: "考前心愿" }, { id: "cheer", label: "给你打气" }];
const colors = [{ id: "yellow", label: "奶黄" }, { id: "pink", label: "浅粉" }, { id: "blue", label: "雾蓝" }, { id: "green", label: "浅绿" }];

export default function MessageWall({ userId, onRegister }: { userId?: string; onRegister: () => void }) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [cursor, setCursor] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [composing, setComposing] = useState(false);
  const [body, setBody] = useState("");
  const [color, setColor] = useState("yellow");
  const [category, setCategory] = useState("today");
  const requestId = useRef("");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const sequence = useRef(0);
  const wallRef = useRef<HTMLElement>(null);
  const activeRequest = useRef<AbortController | null>(null);
  const retryCursor = useRef<number | undefined>(undefined);
  const load = useCallback(async (before?: number) => {
    const version = ++sequence.current;
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    retryCursor.current = before;
    setLoading(true); setLoadError(false);
    try {
      const response = await fetch(`/api/community/messages${before ? `?before=${before}` : ""}`, { cache: "no-store", signal: controller.signal });
      if (response.status === 503) throw new Error("留言服务暂时不可用，请稍后再试。");
      if (!response.ok) throw new Error("留言暂时没有加载成功，请重试。");
      const data = await response.json() as { items: Note[]; nextCursor: number | null };
      if (version !== sequence.current) return;
      setNotes((previous) => {
        if (!before) return data.items;
        const seen = new Set(previous.map(note => note.id));
        return [...previous, ...data.items.filter(note => !seen.has(note.id))];
      });
      setNotice("");
      setCursor(data.nextCursor);
    } catch (error) {
      if (version === sequence.current) { setLoadError(true); setNotice(error instanceof Error ? error.message : "读取失败，请重试。"); }
    } finally { if (version === sequence.current) setLoading(false); }
  }, []);
  useEffect(() => {
    let disposed = false;
    const element = wallRef.current;
    const observer = element && typeof IntersectionObserver !== "undefined"
      ? new IntersectionObserver(entries => {
        if (!disposed && entries.some(entry => entry.isIntersecting)) {
          observer?.disconnect();
          void load();
        }
      }, { rootMargin: "300px 0px" }) : null;
    if (observer && element) observer.observe(element);
    else queueMicrotask(() => { if (!disposed) void load(); });
    return () => { disposed = true; observer?.disconnect(); activeRequest.current?.abort(); sequence.current += 1; };
  }, [load]);
  useEffect(() => {
    if (composing) dialogRef.current?.showModal();
    else dialogRef.current?.close();
  }, [composing]);

  async function act(payload: Record<string, unknown>) {
    if (!userId) { onRegister(); return; }
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); setNotice("");
    try {
      const response = await fetch("/api/community/messages", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      const result = await response.json() as { error?: string; reactions: number; reacted: number };
      if (!response.ok) { if (response.status === 401) { setComposing(false); onRegister(); } throw new Error(result.error || "操作失败，请重试。"); }
      if (payload.action === "create") {
        setComposing(false); setBody(""); requestId.current = ""; await load(); setNotice("你的纸条已经贴上墙了。");
      } else if (payload.action === "delete" || payload.action === "report") {
        setNotes((previous) => previous.filter((note) => note.id !== payload.id));
        setNotice(payload.action === "report" ? "已收到举报，这条留言已对你隐藏。" : "留言已删除。");
      } else setNotes((previous) => previous.map((note) => note.id === payload.id ? { ...note, reactions: result.reactions, reacted: result.reacted } : note));
    } catch (error) { setNotice(error instanceof Error ? error.message : "操作失败，请重试。"); }
    finally { busyRef.current = false; setBusy(false); }
  }

  return <section ref={wallRef} className="message-wall" aria-labelledby="message-wall-title">
    <header className="message-wall-heading"><div><span className="study-kicker">CET通 · 备考留言墙</span><h2 id="message-wall-title">上岸前，留句话。</h2><p>记录今天的小进步，也给下一位同学一点勇气。</p></div><button className="wall-write" onClick={() => { if (!userId) { onRegister(); return; } setNotice(""); setComposing(true); }}>＋ 贴一张</button></header>
    <div className="wall-board" aria-busy={loading}>
      {notes.map((note) => <article className={`wall-note paper-${note.color}`} key={note.id}>
        <span className="wall-tape" aria-hidden="true" /><span className="wall-category">{categories.find((item) => item.id === note.category)?.label ?? "备考留言"}</span>
        <p className="wall-note-body">{note.body}</p>
        <footer><span className="wall-signature">{note.name || "CET通同学"}<time dateTime={new Date(note.createdAt).toISOString()}>{new Date(note.createdAt).toLocaleDateString("zh-CN", { timeZone: "Asia/Shanghai", month: "numeric", day: "numeric" })}</time></span>
          <button disabled={busy || loading} aria-pressed={!!note.reacted} onClick={() => void act({ action: "react", id: note.id, reacted: !note.reacted })}><span aria-hidden="true">🌱</span> {note.reacted ? "已接住" : "接住鼓励"} {note.reactions || ""}</button>
          <button className="wall-note-menu" disabled={busy || loading} onClick={() => { if (!userId) { onRegister(); return; } if (window.confirm(note.mine ? "删除这张留言贴纸？" : "举报这条留言？举报后会对你隐藏。")) void act({ action: note.mine ? "delete" : "report", id: note.id }); }}>{note.mine ? "删除" : "举报"}</button>
        </footer>
      </article>)}
      {!notes.length && !loading && !loadError ? <div className="wall-empty"><span aria-hidden="true">✎</span><h3>第一张纸条，留给你。</h3><p>今天记住的一个词，也值得贴在这里。</p><button onClick={() => { if (userId) setComposing(true); else onRegister(); }}>写下第一句 →</button></div> : null}
      {!notes.length && loading ? <p className="wall-empty">正在展开大家的纸条…</p> : null}
    </div>
    <div className="wall-bottom"><p role="status">{notice || "每一张纸条，都来自正在努力的同学。"}</p>{loadError ? <button onClick={() => void load(retryCursor.current)}>重新加载</button> : cursor ? <button disabled={loading || busy} onClick={() => void load(cursor)}>{loading ? "正在展开…" : "再看看其他纸条 ↓"}</button> : null}</div>
    <dialog ref={dialogRef} className={`wall-compose paper-${color}`} aria-labelledby="wall-compose-title" onCancel={(event) => { event.preventDefault(); if (!busy) setComposing(false); }}>
      <form onSubmit={(event) => { event.preventDefault(); if (!requestId.current) requestId.current = crypto.randomUUID(); void act({ action: "create", body, color, category, requestId: requestId.current }); }}>
        <header><h2 id="wall-compose-title">把这一刻贴下来。</h2><button type="button" disabled={busy} aria-label="关闭留言编辑" onClick={() => setComposing(false)}>×</button></header>
        <fieldset disabled={busy}><legend>这张纸条写给</legend><div className="wall-choices">{categories.map((item) => <button type="button" key={item.id} aria-pressed={category === item.id} onClick={() => { setCategory(item.id); requestId.current = ""; }}>{item.label}</button>)}</div></fieldset>
        <label htmlFor="wall-body">你的留言</label><textarea id="wall-body" required value={body} disabled={busy} onChange={(event) => { setBody(event.target.value); requestId.current = ""; }} placeholder={category === "wish" ? "考完那天，我想对自己说…" : category === "cheer" ? "送给今天也在努力的你…" : "今天，我终于…"} rows={5} />
        <div className="wall-word-count">{Array.from(body.trim()).length} / 160</div>
        <fieldset disabled={busy}><legend>选一张纸</legend><div className="wall-colors">{colors.map((item) => <button type="button" key={item.id} className={`paper-${item.id}`} aria-label={item.label} aria-pressed={color === item.id} onClick={() => { setColor(item.id); requestId.current = ""; }}>{color === item.id ? "✓" : ""}</button>)}</div></fieldset>
        <p className="wall-compose-hint">留言会公开展示你的昵称。请友善交流，避免留下联系方式和个人隐私。</p>
        <p role="status">{notice}</p><button className="wall-submit" disabled={busy || !body.trim() || Array.from(body.trim()).length > 160}>{busy ? "正在贴上墙…" : "贴到留言墙 ↗"}</button>
      </form>
    </dialog>
  </section>;
}
