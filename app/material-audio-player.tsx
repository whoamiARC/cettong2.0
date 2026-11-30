"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { materialAudioUrl } from "@/lib/material-audio";

export default function MaterialAudioPlayer({ materialId, title }: { materialId: string; title: string }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState("");
  const [rate, setRate] = useState(1);
  const pendingSeek = useRef<number | null>(null);
  const attachAudio = useCallback((audio: HTMLAudioElement | null) => {
    const previous = audioRef.current;
    if (previous && previous !== audio) {
      previous.pause();
      previous.removeAttribute("src");
      previous.load();
    }
    audioRef.current = audio;
  }, []);

  useEffect(() => {
    // Starting another recording pauses this one, including native control playback.
    const onOtherPlay = (event: Event) => {
      if (event.target instanceof HTMLMediaElement && event.target !== audioRef.current) audioRef.current?.pause();
    };
    document.addEventListener("play", onOtherPlay, true);
    return () => document.removeEventListener("play", onOtherPlay, true);
  }, []);

  async function togglePlayback() {
    const audio = audioRef.current;
    if (!audio) return;
    if (!audio.paused) { audio.pause(); return; }
    setError("");
    setWaiting(true);
    if (audio.error) audio.load();
    audio.playbackRate = rate;
    try { await audio.play(); }
    catch (reason) {
      if (reason instanceof DOMException && reason.name === "AbortError") { setWaiting(false); return; }
      if (audioRef.current === audio) { setWaiting(false); setError("暂时无法播放，请检查网络或重新登录后再试。"); }
    }
  }

  function seek(seconds: number) {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.readyState === 0 || audio.error) {
      const shouldLoad = !!audio.error || (pendingSeek.current === null && audio.paused && audio.networkState !== audio.NETWORK_LOADING);
      pendingSeek.current = Math.max(0, (pendingSeek.current ?? 0) + seconds);
      setError("");
      setWaiting(true);
      if (shouldLoad) {
        audio.preload = "metadata";
        audio.load();
      }
      return;
    }
    applySeek(audio, audio.currentTime + seconds);
  }

  function applySeek(audio: HTMLAudioElement, time: number) {
    const end = Number.isFinite(audio.duration) ? audio.duration : audio.seekable.length ? audio.seekable.end(audio.seekable.length - 1) : 0;
    if (end <= 0) {
      setWaiting(false);
      setError("音频暂时无法跳转，请播放后重试。");
      return;
    }
    setError("");
    audio.currentTime = Math.max(0, Math.min(end, time));
  }

  return <div className="material-audio-player">
    <div className="material-audio-heading"><span aria-hidden="true">♫</span><div><b>在线听力</b><p>无需下载 · 点击播放后加载</p></div></div>
    {/* Original exam recordings are paired with the source paper/answer files in the library. */}
    {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
    <audio ref={attachAudio} controls controlsList="nodownload" preload="none" src={materialAudioUrl(materialId)} aria-label={title}
      onPlay={() => setPlaying(true)} onPlaying={() => { setWaiting(false); setError(""); }}
      onPause={() => { setPlaying(false); setWaiting(false); }} onEnded={() => { setPlaying(false); setWaiting(false); }}
      onWaiting={() => setWaiting(true)} onCanPlay={() => setWaiting(false)} onLoadedMetadata={(event) => {
        const target = pendingSeek.current;
        pendingSeek.current = null;
        setWaiting(false);
        if (target !== null) applySeek(event.currentTarget, target);
      }}
      onRateChange={(event) => setRate(event.currentTarget.playbackRate)}
      onError={() => { pendingSeek.current = null; setPlaying(false); setWaiting(false); setError("音频暂时无法加载，请检查网络或重新登录后重试。"); }}>
      当前浏览器不支持在线播放，请使用最新版浏览器。
    </audio>
    <div className="material-audio-controls">
      <button type="button" className="material-audio-play" onClick={togglePlayback}>{playing ? "暂停" : error ? "重试播放" : "播放听力"}</button>
      <button type="button" onClick={() => seek(-15)} aria-label="后退15秒">−15 秒</button>
      <button type="button" onClick={() => seek(15)} aria-label="前进15秒">+15 秒</button>
      <label>倍速<select aria-label="听力播放速度" value={rate} onChange={(event) => { const value = Number(event.target.value); setRate(value); if (audioRef.current) audioRef.current.playbackRate = value; }}>{[0.75, 1, 1.25, 1.5, 2].map((value) => <option key={value} value={value}>{value}×</option>)}</select></label>
    </div>
    <p className={`material-audio-status ${error ? "error" : ""}`} role="status">{error || (waiting ? "正在缓冲音频…" : playing ? "正在播放，可拖动进度条定位" : "支持暂停、拖动进度与倍速播放")}</p>
  </div>;
}

export function MaterialAudioDialog({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  // Native dialog provides focus containment and Escape; pointer handler only dismisses the backdrop.
  // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
  return <dialog ref={dialogRef} className="audio-material-modal" aria-labelledby="audio-material-title" onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => { if (event.target === event.currentTarget) { const rect = event.currentTarget.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onClose(); } }}>
    <button type="button" className="close" onClick={onClose} aria-label="关闭听力播放器">×</button>
    {children}
  </dialog>;
}
