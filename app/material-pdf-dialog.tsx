"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  title: string;
  url: string;
  onClose: () => void;
  favorite?: { active: boolean; toggle: () => void };
};

export default function MaterialPdfDialog({ title, url, onClose, favorite }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [imageState, setImageState] = useState<"loading" | "slow" | "ready" | "unavailable">("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  useEffect(() => {
    if (imageState !== "loading") return;
    const timer = window.setTimeout(() => setImageState("slow"), 8000);
    return () => window.clearTimeout(timer);
  }, [imageState, attempt]);

  function retry() {
    setImageState("loading");
    setAttempt((value) => value + 1);
  }

  return <dialog ref={dialogRef} className="material-pdf-dialog" aria-labelledby="material-pdf-title" onCancel={onClose}>
    <header>
      <div>
        <p>PDF 首页预览</p>
        <h2 id="material-pdf-title">{title}</h2>
      </div>
      <button className="material-pdf-close" type="button" aria-label="关闭 PDF 预览" onClick={onClose}>×</button>
    </header>
    <div className="material-pdf-page">
      {imageState === "loading" ? <p role="status">正在加载首页…</p> : null}
      {imageState === "slow" || imageState === "unavailable" ? <div className="material-pdf-status">
        <p role="status">{imageState === "slow" ? "首页加载较慢，正在继续加载。" : "首页预览加载失败。"}</p>
        <button type="button" onClick={retry}>重试首页</button>
      </div> : null}
      {imageState !== "unavailable" ? <img
        key={attempt}
        src={`${url}?preview=first-page${attempt ? `&retry=${attempt}` : ""}`}
        alt={`${title}第一页`}
        fetchPriority="high"
        hidden={imageState !== "ready"}
        onLoad={() => setImageState("ready")}
        onError={() => setImageState("unavailable")}
      /> : null}
    </div>
    <footer>
      {favorite ? <button type="button" aria-pressed={favorite.active} onClick={favorite.toggle}>{favorite.active ? "♥ 已收藏" : "♡ 收藏"}</button> : null}
      <a href={`${url}?download=1`} download>下载原件</a>
      <a className="material-pdf-open" href={url} target="_blank" rel="noreferrer">查看完整 PDF ↗</a>
    </footer>
  </dialog>;
}
