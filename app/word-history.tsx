"use client";

import { useEffect, useRef, useState } from "react";
import { studyStorage as localStorage } from "@/lib/study-storage";
import { filterHistory, historyOptions, historySlice, readLocalWordHistory, type StudiedWord } from "@/lib/word-history";

type HistoryPage = { words: StudiedWord[]; total: number; page: number; pageSize: number };

function HistoryResults({ source, storageKey, legacyKey, exam, query }: { source: "cloud" | "local"; storageKey: string; legacyKey: string; exam: string; query: string }) {
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<HistoryPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [showMeaning, setShowMeaning] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const localResult = useRef<{ key: string; rows: StudiedWord[] } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true); setError(""); setResult(null);
      try {
        const params = new URLSearchParams({ page: String(page), exam, q: query });
        let data: HistoryPage;
        if (source === "local") {
          // Reuse the filtered, sorted list while paging through the same dialog.
          const key = JSON.stringify([storageKey, legacyKey, exam, query, retry]);
          if (localResult.current?.key !== key) {
            const words = readLocalWordHistory(localStorage.getItem(storageKey), localStorage.getItem(legacyKey));
            localResult.current = { key, rows: filterHistory(words, historyOptions(params)) };
          }
          data = historySlice(localResult.current.rows, page);
        } else {
          const response = await fetch(`/api/vocabulary/history?${params}`, { signal: controller.signal, cache: "no-store" });
          if (!response.ok) throw new Error(response.status === 401 ? "登录已失效，请关闭窗口后重新登录。" : "已背单词暂时加载失败，请重试。也可以切换到本机记录。");
          data = await response.json<HistoryPage>();
        }
        if (!controller.signal.aborted) setResult(data);
      } catch (cause) {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "记录暂时无法读取，请重试。");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [page, retry, source, storageKey, legacyKey, exam, query]);

  const index = selected === null ? null : selected === -1 ? Math.max(0, (result?.words.length ?? 1) - 1) : selected;
  const current = index !== null ? result?.words[index] : null;
  const totalPages = Math.max(1, Math.ceil((result?.total ?? 0) / (result?.pageSize ?? 40)));
  const currentPage = result?.page ?? page;

  function turnPage(next: number, selectedIndex: number | null = null) {
    setLoading(true); setPage(next); setSelected(selectedIndex); setShowMeaning(false);
    stageRef.current?.scrollIntoView({ block: "start" });
  }
  function browse(direction: -1 | 1) {
    if (!result || index === null || loading) return;
    setShowMeaning(false);
    if (direction === -1 && index === 0) turnPage(currentPage - 1, -1);
    else if (direction === 1 && index === result.words.length - 1) turnPage(currentPage + 1, 0);
    else setSelected(index + direction);
  }

  return <div className="word-history-results" ref={stageRef}>
    <div className="word-history-count" aria-live="polite"><span>{loading ? "正在读取记录…" : result ? <>共 <b>{result.total}</b> 个已背单词{query ? "匹配当前搜索" : "，重复学习只计一个词"}</> : "读取记录失败"}</span><small>{source === "cloud" ? "账号云端记录" : "当前账号的本机记录"}</small></div>
    {loading ? <p className="word-history-empty" role="status">正在整理你的单词足迹…</p>
      : error ? <div className="word-history-empty" role="alert"><p>{error}</p><button type="button" onClick={() => setRetry((value) => value + 1)}>重新加载</button></div>
      : !result?.words.length ? <div className="word-history-empty"><b>{query ? "没有找到这个词" : "这里还没有已背单词"}</b><p>{query ? "试试其他单词或中文释义。" : "在背词页查看释义，再点击“记住了”或“还不熟”，就会留下记录。"}</p></div>
      : current && index !== null ? <div className="word-history-review">
        <button type="button" className="word-history-back" onClick={() => { setSelected(null); setShowMeaning(false); }}>← 返回已背列表</button>
        <small>{current.exam === "CET-4" ? "四级" : "六级"} · 第 {(currentPage - 1) * result.pageSize + index + 1} / {result.total} 个</small>
        <h3>{current.word}</h3><p>{current.phonetic}</p>
        <div className="word-history-meaning" aria-live="polite">{showMeaning ? <strong>{current.meaning}</strong> : <span>还记得它的意思吗？先回忆，再揭晓。</span>}</div>
        <button type="button" className="word-history-reveal" onClick={() => setShowMeaning((value) => !value)}>{showMeaning ? "隐藏释义" : "查看释义"}</button>
        <div className="word-history-progress"><span>掌握度 {current.mastery}%</span><progress value={current.mastery} max={100} aria-label="记录中的掌握度" /><small>学习 {current.reviewCount} 次 · 仅供复习参考</small></div>
        <nav className="word-history-navigation" aria-label="逐词回看"><button type="button" disabled={currentPage === 1 && index === 0} onClick={() => browse(-1)}>← 上一个</button><button type="button" disabled={currentPage === totalPages && index === result.words.length - 1} onClick={() => browse(1)}>下一个 →</button></nav>
        <p className="word-history-hint">回看不会修改掌握度、今日目标或背词位置。</p>
      </div>
      : <><div className="word-history-list">{result.words.map((item, wordIndex) => <button type="button" key={item.wordId} onClick={() => { setSelected(wordIndex); setShowMeaning(false); stageRef.current?.scrollIntoView({ block: "start" }); }}><span><b>{item.word}</b><small>{item.phonetic || (item.exam === "CET-4" ? "CET-4" : "CET-6")}</small></span><p>{item.meaning}</p><footer><span>{item.exam === "CET-4" ? "四级" : "六级"} · 掌握度 {item.mastery}%</span><strong>回看 →</strong></footer></button>)}</div>
        <nav className="word-history-pagination" aria-label="已背列表分页"><button type="button" disabled={currentPage <= 1} onClick={() => turnPage(currentPage - 1)}>上一页</button><span>{currentPage} / {totalPages}</span><button type="button" disabled={currentPage >= totalPages} onClick={() => turnPage(currentPage + 1)}>下一页</button></nav></>}
  </div>;
}

function HistoryDialog({ signedIn, storageKey, legacyKey, onClose }: { signedIn: boolean; storageKey: string; legacyKey: string; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [source, setSource] = useState<"cloud" | "local">(signedIn ? "cloud" : "local");
  const [exam, setExam] = useState("all");
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  useEffect(() => {
    const dialog = dialogRef.current;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    dialog?.showModal();
    document.body.style.overflow = "hidden";
    return () => { dialog?.close(); document.body.style.overflow = previousOverflow; if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus(); };
  }, []);

  return <dialog ref={dialogRef} className="word-history-dialog" aria-labelledby="word-history-title" onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <header className="word-history-header"><div><span>YOUR WORD JOURNEY</span><h2 id="word-history-title">背过的词，都在这里</h2><p>记住的、不熟的，都可以慢慢回看。</p></div><button type="button" className="word-history-close" onClick={onClose} aria-label="关闭已背单词">×</button></header>
    <div className="word-history-body">
      <div className="word-history-filters"><div role="group" aria-label="已背单词考试级别">{[["all", "全部"], ["CET-4", "四级"], ["CET-6", "六级"]].map(([value, label]) => <button type="button" key={value} aria-pressed={exam === value} onClick={() => setExam(value)}>{label}</button>)}</div>
        {signedIn ? <label>记录来源<select value={source} onChange={(event) => setSource(event.target.value === "cloud" ? "cloud" : "local")}><option value="cloud">云端记录</option><option value="local">本机记录</option></select></label> : null}
      </div>
      <form className="word-history-search" role="search" onSubmit={(event) => { event.preventDefault(); setQuery(input.trim()); }}><input aria-label="搜索已背单词或中文释义" placeholder="搜索单词或中文释义" value={input} maxLength={80} onChange={(event) => setInput(event.target.value)} /><button type="submit">搜索</button>{query ? <button type="button" onClick={() => { setQuery(""); setInput(""); }}>清除</button> : null}</form>
      {source === "local" ? <p className="word-history-local-note">{signedIn ? "仅显示这个账号在当前浏览器保存的记录；换设备请查看云端记录。" : "游客记录仅保存在当前浏览器。旧版未保存词名的记录无法补全，新背的词会完整保留。"}</p> : null}
      <HistoryResults key={`${source}:${exam}:${query}`} source={source} storageKey={storageKey} legacyKey={legacyKey} exam={exam} query={query} />
    </div>
  </dialog>;
}

// The parent keys this component by account scope; changing account unmounts and aborts requests.
export default function WordHistory({ signedIn, storageKey, legacyKey, disabled }: { signedIn: boolean; storageKey: string; legacyKey: string; disabled: boolean }) {
  const [open, setOpen] = useState(false);
  return <><button type="button" className="word-history-trigger" disabled={disabled} onClick={() => setOpen(true)}><span aria-hidden="true">↺</span><span><b>查看已背单词</b><small>记住的、不熟的，都能回看</small></span><strong aria-hidden="true">→</strong></button>{open ? <HistoryDialog signedIn={signedIn} storageKey={storageKey} legacyKey={legacyKey} onClose={() => setOpen(false)} /> : null}</>;
}
