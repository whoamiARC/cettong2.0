"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { WallNote, WallPage } from "@/lib/message-wall-data";
import { canReadAhead, fetchWallPage, startWallRead, wallPageUrl, type WallCursor, type WallRead, type WallSort } from "./message-wall-client";

const categories = [{ id: "today", label: "今日小进步" }, { id: "wish", label: "考前心愿" }, { id: "cheer", label: "给你打气" }];
const colors = [{ id: "yellow", label: "奶黄" }, { id: "pink", label: "浅粉" }, { id: "blue", label: "雾蓝" }, { id: "green", label: "浅绿" }];
const subscribeToHydration = () => () => {};
const clientReady = () => true;
const serverReady = () => false;
const noteTime = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export default function MessageWall({ userId, authReady, initialPage, initialRead, onRegister }: {
  userId?: string;
  authReady: boolean;
  initialPage?: WallPage;
  initialRead?: WallRead;
  onRegister: () => void;
}) {
  const interactive = useSyncExternalStore(subscribeToHydration, clientReady, serverReady);
  const [firstPage] = useState(() => initialPage ?? initialRead?.page);
  const [notes, setNotes] = useState<WallNote[]>(firstPage?.items ?? []);
  const [sort, setSort] = useState<WallSort>("newest");
  const sortChanged = useRef(false);
  const localSort = useRef<WallSort | null>(null);
  const [cursor, setCursor] = useState<WallCursor | null>(firstPage?.nextCursor ?? null);
  const [loading, setLoading] = useState(!firstPage);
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
  const activeRequest = useRef<AbortController | null>(null);
  const retryCursor = useRef<WallCursor | undefined>(undefined);
  const upcoming = useRef<{ url: string; read: WallRead; controller: AbortController; at: number } | null>(null);
  const load = useCallback(async (before?: WallCursor, initial?: WallRead) => {
    const version = ++sequence.current;
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    retryCursor.current = before;
    setLoading(true); setLoadError(false); setNotice("");
    const slowTimer = window.setTimeout(() => {
      if (version === sequence.current) setNotice("网络较慢，纸条还在加载。");
    }, 3000);
    try {
      const url = wallPageUrl(sort, before);
      const prefetched = upcoming.current?.url === url && Date.now() - upcoming.current.at < 20_000 ? upcoming.current : null;
      if (!prefetched) upcoming.current?.controller.abort();
      upcoming.current = null;
      const data = await (initial?.promise ?? prefetched?.read.promise ?? fetchWallPage(url, controller.signal));
      if (version !== sequence.current) return;
      setNotes((previous) => {
        if (!before) return data.items;
        const seen = new Set(previous.map(note => note.id));
        return [...previous, ...data.items.filter(note => !seen.has(note.id))];
      });
      setNotice("");
      setCursor(sort === "popular" ? data.nextPage ?? null : data.nextCursor);
    } catch (error) {
      if (version === sequence.current) { setLoadError(true); setNotice(error instanceof Error ? error.message : "读取失败，请重试。"); }
    } finally {
      window.clearTimeout(slowTimer);
      if (version === sequence.current) setLoading(false);
    }
  }, [sort]);
  useEffect(() => {
    let disposed = false;
    if (localSort.current !== sort && (!firstPage || sortChanged.current)) {
      queueMicrotask(() => { if (!disposed) void load(undefined, sortChanged.current ? undefined : initialRead); });
    }
    return () => { disposed = true; activeRequest.current?.abort(); sequence.current += 1; };
  }, [firstPage, initialRead, load, sort]);
  useEffect(() => {
    if (cursor === null || loading || busy || loadError) return;
    const timer = window.setTimeout(() => {
      if (!canReadAhead()) return;
      upcoming.current?.controller.abort();
      const controller = new AbortController();
      const url = wallPageUrl(sort, cursor);
      const read = startWallRead(url, controller);
      upcoming.current = { url, read, controller, at: Date.now() };
      void read.promise.catch(() => { if (upcoming.current?.read === read) upcoming.current = null; });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [cursor, sort, loading, busy, loadError]);
  useEffect(() => () => {
    upcoming.current?.controller.abort();
    upcoming.current = null;
  }, [sort]);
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
      } else {
        setNotes((previous) => {
          const updated = previous.map((note) => note.id === payload.id ? { ...note, reactions: result.reactions, reacted: result.reacted } : note);
          return sort === "popular" ? updated.sort((a, b) => b.reactions - a.reactions || b.id - a.id) : updated;
        });
      }
    } catch (error) { setNotice(error instanceof Error ? error.message : "操作失败，请重试。"); }
    finally { busyRef.current = false; setBusy(false); }
  }

  function writeNote() {
    if (!userId) { onRegister(); return; }
    setNotice("");
    setComposing(true);
  }

  return <section className="message-wall" aria-labelledby="message-wall-title">
    <a href="/" className="wall-home-link">← 学习首页</a>
    <header className="message-wall-heading">
      <div><h1 id="message-wall-title">备考留言墙</h1><p>记录今天的小进步，也给下一位同学一点勇气。</p></div>
      <button className="wall-write" disabled={!authReady} onClick={writeNote}>＋ 贴一张</button>
    </header>
    <div className="wall-sort" role="group" aria-label="留言排序">
      {([{ id: "newest", label: "最新发布" }, { id: "popular", label: "点赞最多" }] as const).map((option) =>
        <button key={option.id} type="button" aria-pressed={sort === option.id} disabled={!interactive || busy || loading}
          onClick={() => {
            if (sort === option.id) return;
            sortChanged.current = true;
            if (cursor === null && !loadError) {
              localSort.current = option.id;
              setNotes((previous) => [...previous].sort((a, b) =>
                (option.id === "popular" ? b.reactions - a.reactions : 0) || b.id - a.id
              ));
              setSort(option.id);
              return;
            }
            localSort.current = null;
            setCursor(null);
            setLoadError(false);
            setLoading(true);
            setSort(option.id);
          }}>{option.label}</button>
      )}
    </div>
    <div className="wall-board" aria-busy={loading}>
      {notes.map((note) => <article className={`wall-note paper-${note.color}`} key={note.id}>
        <span className="wall-tape" aria-hidden="true" /><span className="wall-category">{categories.find((item) => item.id === note.category)?.label ?? "备考留言"}</span>
        <p className="wall-note-body">{note.body}</p>
        <footer><span className="wall-signature">{note.name || "CET通同学"}<time dateTime={new Date(note.createdAt).toISOString()}>{noteTime.format(note.createdAt)}</time></span>
          <button disabled={!authReady || busy || loading} aria-pressed={!!note.reacted} onClick={() => void act({ action: "react", id: note.id, reacted: !note.reacted })}><span aria-hidden="true">🌱</span> {note.reacted ? "已接住" : "接住鼓励"} {note.reactions}</button>
          <button className="wall-note-menu" disabled={!authReady || busy || loading} onClick={() => { if (!userId) { onRegister(); return; } if (window.confirm(note.mine ? "删除这张留言贴纸？" : "举报这条留言？举报后会对你隐藏。")) void act({ action: note.mine ? "delete" : "report", id: note.id }); }}>{note.mine ? "删除" : "举报"}</button>
        </footer>
      </article>)}
      {!notes.length && !loading && !loadError ? <div className="wall-empty"><span aria-hidden="true">✎</span><h2>第一张纸条，留给你。</h2><p>今天记住的一个词，也值得贴在这里。</p><button disabled={!authReady} onClick={writeNote}>写下第一句 →</button></div> : null}
      {!notes.length && loading ? <p className="wall-empty">正在展开大家的纸条…</p> : null}
    </div>
    <div className="wall-bottom"><p role="status">{notice}</p>{loadError ? <button onClick={() => void load(retryCursor.current)}>重新加载</button> : cursor ? <button disabled={!interactive || loading || busy} onClick={() => void load(cursor)}>{loading ? "正在展开…" : "再看看其他纸条 ↓"}</button> : null}</div>
    <dialog ref={dialogRef} className={`wall-compose paper-${color}`} aria-labelledby="wall-compose-title" onCancel={(event) => { event.preventDefault(); if (!busy) setComposing(false); }}>
      <form onSubmit={(event) => { event.preventDefault(); if (!requestId.current) requestId.current = crypto.randomUUID(); void act({ action: "create", body, color, category, requestId: requestId.current }); }}>
        <header><h2 id="wall-compose-title">把这一刻贴下来。</h2><button type="button" disabled={busy} aria-label="关闭留言编辑" onClick={() => setComposing(false)}>×</button></header>
        <fieldset disabled={busy}><legend>这张纸条写给</legend><div className="wall-choices">{categories.map((item) => <button type="button" key={item.id} aria-pressed={category === item.id} onClick={() => { setCategory(item.id); requestId.current = ""; }}>{item.label}</button>)}</div></fieldset>
        <label htmlFor="wall-body">你的留言</label><textarea id="wall-body" required value={body} disabled={busy} onChange={(event) => { setBody(event.target.value); requestId.current = ""; }} placeholder={category === "wish" ? "考完那天，我想对自己说…" : category === "cheer" ? "送给今天也在努力的你…" : "今天，我终于…"} rows={5} />
        <div className="wall-word-count">{Array.from(body.trim()).length} / 160</div>
        <fieldset disabled={busy}><legend>选一张纸</legend><div className="wall-colors">{colors.map((item) => <button type="button" key={item.id} className={`paper-${item.id}`} aria-label={item.label} aria-pressed={color === item.id} onClick={() => { setColor(item.id); requestId.current = ""; }}>{color === item.id ? "✓" : ""}</button>)}</div></fieldset>
        <p id="wall-public-disclosure" className="wall-compose-hint">留言正文、昵称、发布时间和点赞数会公开展示。请勿填写手机号、微信号或他人的个人信息。 <a href="/privacy#message-wall" target="_blank" rel="noopener noreferrer">公开范围与删除说明</a></p>
        <p role="status">{notice}</p><button className="wall-submit" aria-describedby="wall-public-disclosure" disabled={busy || !body.trim() || Array.from(body.trim()).length > 160}>{busy ? "正在贴上墙…" : "同意公开并发布"}</button>
      </form>
    </dialog>
  </section>;
}
