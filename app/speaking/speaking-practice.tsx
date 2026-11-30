"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SPEAKING_PACK, SPEAKING_RECORDING_MAX_BYTES, speakingAudioExtensions, speakingAudioTypes, speakingSentences, speakingTasks, type SpeakingFeedback, type SpeakingTask } from "@/lib/speaking-tasks";
import type { SpeakingCreditBalance } from "@/lib/speaking-credits";
import { encodeSpeakingWav } from "./speaking-wav";

type Phase = "ready" | "permission" | "preparing" | "recording" | "processing" | "review";
type CreditStatus = { available: boolean; signedIn: boolean; balance: SpeakingCreditBalance | null };
type SpeechTarget = "material" | "feedback";
const formatTime = (seconds: number) => {
  const whole = Math.floor(seconds);
  return `${String(Math.floor(whole / 60)).padStart(2, "0")}:${String(whole % 60).padStart(2, "0")}`;
};
const recorderFormats = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"];
const speakingPackLabel = `${SPEAKING_PACK.credits} 次 AI 批改 · ¥${SPEAKING_PACK.priceFen / 100}`;

async function prepareReplay(clip: Blob, durationMs: number) {
  if (!clip.type.startsWith("audio/webm") || durationMs <= 0) return clip;
  try {
    const { fixWebmDuration } = await import("@fix-webm-duration/fix");
    return await fixWebmDuration(clip, durationMs, { logger: false });
  } catch {
    return clip;
  }
}

function microphoneError(reason: unknown) {
  const name = reason instanceof DOMException ? reason.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "网页没能使用麦克风。若已允许本站录音，请检查系统是否允许当前浏览器或应用使用麦克风，也可以上传已有录音。";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "没有找到可用的麦克风。请检查设备连接，或上传已有录音。";
  if (name === "NotReadableError" || name === "AbortError") return "麦克风连接失败。请先退出其他录音或通话应用，再重试。";
  return "没有打开麦克风，可以重试或上传已有录音。";
}

export default function SpeakingPractice({ initialExam }: { initialExam: SpeakingTask["exam"] }) {
  const [task, setTask] = useState<SpeakingTask>(() => speakingTasks.find((item) => item.exam === initialExam) ?? speakingTasks[0]);
  const [phase, setPhase] = useState<Phase>("ready");
  const [remaining, setRemaining] = useState(task.preparationSeconds);
  const [recordingUrl, setRecordingUrl] = useState("");
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [playbackPosition, setPlaybackPosition] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [replayError, setReplayError] = useState("");
  const [demoUrl, setDemoUrl] = useState("");
  const [demoTarget, setDemoTarget] = useState<SpeechTarget>("material");
  const [demoLoading, setDemoLoading] = useState(false);
  const [feedback, setFeedback] = useState<SpeakingFeedback | null>(null);
  const [transcript, setTranscript] = useState("");
  const [error, setError] = useState("");
  const [demoError, setDemoError] = useState("");
  const [sending, setSending] = useState(false);
  const [credits, setCredits] = useState<CreditStatus | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const capture = useRef<MediaStream | null>(null);
  const deadline = useRef(0);
  const recordingStartedAt = useRef(0);
  const recordingStoppedAt = useRef(0);
  const runId = useRef(0);
  const recording = useRef<Blob | null>(null);
  const upload = useRef<AbortController | null>(null);
  const demoRequest = useRef<AbortController | null>(null);
  const recordingHref = useRef("");
  const demoHref = useRef("");
  const demoKey = useRef("");
  const demoPlayer = useRef<HTMLAudioElement>(null);
  const feedbackPlayer = useRef<HTMLAudioElement>(null);
  const replayPlayer = useRef<HTMLAudioElement>(null);
  const reviewDialog = useRef<HTMLDialogElement>(null);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const creditAction = useRef<HTMLButtonElement | HTMLAnchorElement | null>(null);
  const recordingInput = useRef<HTMLInputElement>(null);
  const active = phase !== "ready" && phase !== "review";
  const topics = speakingTasks.filter((item) => item.exam === task.exam);
  const needsLogin = credits && !credits.signedIn;
  const balance = credits?.balance;
  const needsCredits = needsLogin || (balance && !balance.freeRemaining && !balance.savedRemaining);

  const releaseMic = useCallback(() => {
    recorder.current = null;
    capture.current?.getTracks().forEach((track) => track.stop());
    capture.current = null;
  }, []);

  const stopDemo = useCallback(() => {
    demoRequest.current?.abort();
    demoRequest.current = null;
    demoPlayer.current?.pause();
    feedbackPlayer.current?.pause();
    window.speechSynthesis?.cancel();
  }, []);

  const discardRecording = useCallback(() => {
    ++runId.current;
    const current = recorder.current;
    if (current?.state === "recording") current.stop();
    releaseMic();
    upload.current?.abort();
    upload.current = null;
    if (recordingHref.current) URL.revokeObjectURL(recordingHref.current);
    recordingHref.current = "";
    recording.current = null;
  }, [releaseMic]);

  useEffect(() => () => {
    discardRecording();
    stopDemo();
    if (demoHref.current) URL.revokeObjectURL(demoHref.current);
  }, [discardRecording, stopDemo]);

  useEffect(() => {
    const dialog = reviewDialog.current;
    if (phase === "review" && recordingUrl && dialog && !dialog.open) dialog.showModal();
  }, [phase, recordingUrl]);

  const refreshCredits = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await fetch("/api/speaking/credits", { cache: "no-store", signal });
      if (response.ok) setCredits(await response.json() as CreditStatus);
    } catch {
      // The review and replay still work when the balance service is unavailable.
    }
  }, []);

  useEffect(() => {
    if (phase !== "review") return;
    const controller = new AbortController();
    const refresh = () => void refreshCredits(controller.signal);
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      controller.abort();
      window.removeEventListener("focus", refresh);
    };
  }, [phase, refreshCredits]);

  function showRecording(clip: Blob, duration = 0) {
    recording.current = clip;
    recordingHref.current = URL.createObjectURL(clip);
    setRecordingUrl(recordingHref.current);
    setRecordingDuration(duration);
    setPlaybackPosition(0);
    setPlaying(false);
    setReplayError("");
    setPhase("review");
  }

  function loadRecordingFile(file: File) {
    const detectedType = file.type.toLowerCase().split(";")[0];
    const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
    const mimeType = speakingAudioTypes.has(detectedType) ? detectedType
      : Object.hasOwn(speakingAudioExtensions, extension) ? speakingAudioExtensions[extension] : undefined;
    if (!mimeType || !file.size) {
      setError("请选一段可播放的音频，例如 MP3、M4A 或 WebM。");
      return;
    }
    if (file.size > SPEAKING_RECORDING_MAX_BYTES) {
      setError("录音超过 2 MB，请选一段较短的录音。");
      return;
    }
    discardRecording();
    stopDemo();
    const clip = file.slice(0, file.size, mimeType);
    showRecording(clip);
    setDemoLoading(false);
    setFeedback(null);
    setTranscript("");
    setError("");
  }

  function reset(next: SpeakingTask) {
    discardRecording();
    stopDemo();
    if (demoHref.current) URL.revokeObjectURL(demoHref.current);
    demoHref.current = "";
    demoKey.current = "";
    setTask(next);
    setPhase("ready");
    setRemaining(next.preparationSeconds);
    setRecordingUrl("");
    setRecordingDuration(0);
    setPlaybackPosition(0);
    setPlaying(false);
    setReplayError("");
    setDemoUrl("");
    setDemoLoading(false);
    setFeedback(null);
    setTranscript("");
    setError("");
    setDemoError("");
    setSending(false);
  }

  async function startPreparation() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("当前浏览器无法在网页里录音，你可以上传已有录音。");
      return;
    }
    setError("");
    stopDemo();
    setDemoLoading(false);
    setPhase("permission");
    const currentRun = ++runId.current;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (currentRun !== runId.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      capture.current = stream;
      const mimeType = recorderFormats.find((format) => MediaRecorder.isTypeSupported(format));
      const media = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: 64000 });
      const chunks: Blob[] = [];
      recorder.current = media;
      media.ondataavailable = ({ data }) => { if (data.size) chunks.push(data); };
      media.onstop = async () => {
        if (currentRun !== runId.current) return;
        const durationMs = Math.max(0, (recordingStoppedAt.current || performance.now()) - recordingStartedAt.current);
        releaseMic();
        const clip = new Blob(chunks, { type: media.mimeType || chunks[0]?.type });
        if (!clip.size) {
          setError("没有录到声音，请检查麦克风后重试。");
          setRemaining(task.preparationSeconds);
          setPhase("ready");
          return;
        }
        setPhase("processing");
        const playable = await prepareReplay(clip, durationMs);
        if (currentRun === runId.current) showRecording(playable, durationMs / 1000);
      };
      media.onerror = () => {
        if (currentRun !== runId.current) return;
        discardRecording();
        setError("录音中断，请检查麦克风后再开始。");
        setRemaining(task.preparationSeconds);
        setPhase("ready");
      };
      deadline.current = Date.now() + task.preparationSeconds * 1000;
      setRemaining(task.preparationSeconds);
      setPhase("preparing");
    } catch (reason) {
      if (currentRun !== runId.current) return;
      releaseMic();
      setPhase("ready");
      setError(microphoneError(reason));
    }
  }

  const startRecording = useCallback(() => {
    const media = recorder.current;
    if (!media || media.state !== "inactive") return;
    try {
      if (!capture.current?.active) throw new Error("Mic disconnected");
      media.start();
      recordingStartedAt.current = performance.now();
      recordingStoppedAt.current = 0;
      deadline.current = Date.now() + task.answerSeconds * 1000;
      setRemaining(task.answerSeconds);
      setPhase("recording");
    } catch {
      releaseMic();
      setError("麦克风已断开，请重新开始。");
      setRemaining(task.preparationSeconds);
      setPhase("ready");
    }
  }, [releaseMic, task]);

  const stopRecording = useCallback(() => {
    const media = recorder.current;
    if (media?.state !== "recording") return;
    recordingStoppedAt.current = performance.now();
    setPhase("processing");
    media.stop();
  }, []);

  useEffect(() => {
    if (phase !== "preparing" && phase !== "recording") return;
    function tick() {
      const seconds = Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000));
      setRemaining(seconds);
      if (seconds === 0) {
        if (phase === "preparing") startRecording();
        else stopRecording();
      }
    }
    const tickTimer = window.setInterval(tick, 200);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(tickTimer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [phase, startRecording, stopRecording]);

  function speak(text: string) {
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return false;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-US";
    utterance.rate = 0.9;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
    return true;
  }

  async function playDemo(target: SpeechTarget, payload: { questionId: string; sentenceIndex?: number } | { practiceText: string; speechProof?: string }, spokenText: string) {
    const player = (target === "feedback" ? feedbackPlayer : demoPlayer).current;
    if (!player) return;
    if (demoRequest.current) return;
    setDemoTarget(target);
    setDemoError("");
    replayPlayer.current?.pause();
    stopDemo();
    const key = JSON.stringify(payload);
    const play = (href: string) => {
      if (player.src !== href) player.src = href;
      else player.currentTime = 0;
      void player.play().catch(() => {
        if (demoHref.current === href && player.paused) setDemoError("音频已准备好，点播放器上的播放键即可收听。");
      });
    };
    if (demoKey.current === key && demoHref.current) {
      play(demoHref.current);
      return;
    }
    if (demoHref.current) URL.revokeObjectURL(demoHref.current);
    demoHref.current = "";
    demoKey.current = "";
    setDemoUrl("");
    const controller = new AbortController();
    demoRequest.current = controller;
    setDemoLoading(true);
    try {
      const response = await fetch("/api/audio/speech", {
        method: "POST", headers: { "content-type": "application/json" },
        body: key, signal: controller.signal,
      });
      if (!response.ok || !response.headers.get("content-type")?.startsWith("audio/")) throw new Error();
      const audio = await response.blob();
      if (controller.signal.aborted || !player.isConnected) return;
      demoHref.current = URL.createObjectURL(audio);
      demoKey.current = key;
      setDemoUrl(demoHref.current);
      play(demoHref.current);
    } catch {
      if (!controller.signal.aborted) {
        const usingBrowser = target === "feedback" && speak(spokenText);
        setDemoError(usingBrowser ? "已尝试使用设备朗读。若没有声音，可以稍后重试。" : "示范音频暂时无法播放，请稍后重试。");
      }
    } finally {
      if (demoRequest.current === controller) {
        demoRequest.current = null;
        setDemoLoading(false);
      }
    }
  }

  async function getFeedback() {
    const clip = recording.current;
    if (!clip || upload.current) return;
    if (needsCredits) {
      creditAction.current?.focus();
      return;
    }
    const controller = new AbortController();
    upload.current = controller;
    setSending(true);
    setError("");
    try {
      const audio = await encodeSpeakingWav(clip).catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          setError(reason instanceof Error ? reason.message : "没能读取这段录音，可以重新录制或换一份音频。");
        }
        return null;
      });
      if (!audio || controller.signal.aborted) return;
      const response = await fetch(`/api/speaking/feedback?task=${encodeURIComponent(task.id)}`, {
        method: "POST", headers: { "content-type": audio.type }, body: audio, signal: controller.signal,
      });
      const result = await response.json().catch(() => ({})) as SpeakingFeedback & { error?: string; balance?: SpeakingCreditBalance | null };
      if (controller.signal.aborted) return;
      if (result.transcript) setTranscript(result.transcript);
      if (!response.ok || !(result.covered || result.practiceOnly) || !result.improvements?.length || !result.practiceLines?.length) {
        setError(result.error || "暂时没有拿到反馈，可以保留录音再试一次。");
        if (response.status === 401 || response.status === 402) void refreshCredits(controller.signal);
        return;
      }
      setFeedback(result);
      const updatedBalance = result.balance;
      if (updatedBalance) setCredits((status) => status && { ...status, balance: updatedBalance });
    } catch {
      if (!controller.signal.aborted) setError("连接暂时中断，录音还在，可以重试。");
    } finally {
      if (upload.current === controller) {
        upload.current = null;
        setSending(false);
      }
    }
  }

  function syncReplay(audio: HTMLAudioElement) {
    if (Number.isFinite(audio.duration) && audio.duration > 0) setRecordingDuration(audio.duration);
    else if (audio.ended && audio.currentTime > 0) setRecordingDuration(audio.currentTime);
    setPlaybackPosition(audio.currentTime);
  }

  async function loadReplayMetadata(audio: HTMLAudioElement) {
    syncReplay(audio);
    const clip = recording.current;
    if (Number.isFinite(audio.duration) || recordingDuration > 0 || !clip || !window.AudioContext) return;
    const context = new AudioContext();
    try {
      const decoded = await context.decodeAudioData(await clip.arrayBuffer());
      if (audio === replayPlayer.current && !Number.isFinite(audio.duration)) setRecordingDuration(decoded.duration);
    } catch {
      // The browser can still learn the duration once it reaches the end of the recording.
    } finally {
      void context.close().catch(() => {});
    }
  }

  function toggleReplay() {
    const audio = replayPlayer.current;
    if (!audio) return;
    if (!audio.paused) {
      audio.pause();
      return;
    }
    setReplayError("");
    if (audio.ended) audio.currentTime = 0;
    void audio.play().catch(() => {
      if (audio === replayPlayer.current) setReplayError("录音暂时无法播放，请重试。");
    });
  }

  function seekReplay(seconds: number) {
    const audio = replayPlayer.current;
    if (!audio || !recordingDuration || audio.readyState < 1) return;
    audio.currentTime = seconds;
    setPlaybackPosition(audio.currentTime);
  }

  function openReview(action?: "play" | "feedback") {
    reviewDialog.current?.close();
    reviewHeading.current?.focus();
    if (action === "play") toggleReplay();
    if (action === "feedback") void getFeedback();
  }

  return <main className="speaking-page">
    <nav className="speaking-nav" aria-label="返回学习"><a href="/">CET通</a><a href="/practice">每日刷题 ↗</a></nav>
    <header className="speaking-heading">
      <p>登录后每天免费 AI 批改 1 次</p>
      <h1>AI 四六级口语</h1>
      <p>听示范，限时开口，再用一条具体反馈重练。</p>
    </header>
    <fieldset className="speaking-selectors" disabled={active || sending}>
      <legend className="speaking-visually-hidden">选择考试级别和题目</legend>
      <div className="speaking-exams">
        {(["CET-4", "CET-6"] as const).map((exam) => <button type="button" key={exam} aria-pressed={task.exam === exam}
          onClick={() => { if (task.exam !== exam) reset(speakingTasks.find((item) => item.exam === exam)!); }}>{exam === "CET-4" ? "四级朗读" : "六级陈述"}</button>)}
      </div>
      <label>练习主题 <select value={task.id} onChange={(event) => {
        const next = topics.find((item) => item.id === event.target.value);
        if (next) reset(next);
      }}>{topics.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
    </fieldset>

    <div className="speaking-grid">
      <section className="speaking-material" aria-labelledby="speaking-topic">
        <span className="speaking-task-kind">{task.kind === "reading" ? "短文朗读" : "个人陈述"}</span>
        <h2 id="speaking-topic">{task.title}</h2>
        <p className="speaking-instruction" lang="en">{task.instruction}</p>
        {task.kind === "reading"
          ? <p className="speaking-passage" lang="en">{task.passage}</p>
          : <div className="speaking-passage" lang="en"><p>{task.situation}</p><ul>{task.points.map((point) => <li key={point}>{point}</li>)}</ul></div>}
        {!active ? <div className="speaking-demo">
          <details key={task.id}>
            <summary>{task.kind === "reading" ? "这段怎么读" : "这个话题怎么讲"}</summary>
            <ul>{task.coaching.map((line) => <li key={line}>{line}</li>)}</ul>
            {task.kind === "statement" ? <p lang="en">{task.sample}</p> : <ol className="speaking-sentences">
              {speakingSentences(task.passage).map((sentence, index) => <li key={sentence}>
                <span lang="en">{sentence}</span>
                <button type="button" className="speaking-secondary" aria-label={`听第 ${index + 1} 句`} disabled={demoLoading}
                  onClick={() => void playDemo("material", { questionId: task.id, sentenceIndex: index }, sentence)}>▶ 听这句</button>
              </li>)}
            </ol>}
          </details>
          <button type="button" className="speaking-secondary" disabled={demoLoading}
            onClick={() => void playDemo("material", { questionId: task.id }, task.kind === "reading" ? task.passage : task.sample)}>{demoLoading && demoTarget === "material" ? "正在准备示范…" : "▶ 听英文示范"}</button>
          {/* The full demonstration text is shown above in the passage or sample. */}
          {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
          <audio ref={demoPlayer} hidden={!demoUrl || demoTarget !== "material"} controls preload="metadata" aria-label="英文示范录音"
            onPlay={() => { setDemoError(""); replayPlayer.current?.pause(); window.speechSynthesis?.cancel(); }} />
          {demoError && demoTarget === "material" ? <p role="status">{demoError}</p> : null}
        </div> : null}
      </section>

      <aside className="speaking-timer" aria-labelledby="speaking-timer-title">
        <h2 id="speaking-timer-title">口试计时</h2>
        <dl><div><dt>准备</dt><dd>{task.preparationSeconds} 秒</dd></div><div><dt>作答</dt><dd>{task.answerSeconds} 秒</dd></div></dl>
        <div className="speaking-clock" data-recording={phase === "recording"}>
          <span role="status">{phase === "preparing" ? "正在准备" : phase === "recording" ? "正在录音" : phase === "review" ? "作答结束" : phase === "processing" ? "正在保存录音" : "准备倒计时"}</span>
          {phase !== "review" && phase !== "processing" ? <strong>{formatTime(remaining)}</strong> : null}
        </div>
        {phase === "ready" ? <>
          <button type="button" className="speaking-start" onClick={() => void startPreparation()}>开始准备</button>
          <button type="button" className="speaking-secondary" onClick={() => recordingInput.current?.click()}>上传已有录音</button>
        </> : null}
        {phase === "permission" ? <p>请在浏览器里允许使用麦克风。</p> : null}
        {phase === "preparing" ? <><button type="button" className="speaking-start" onClick={startRecording}>现在开始作答</button><p>准备时间结束会自动开始录音。</p></> : null}
        {phase === "recording" ? <button type="button" className="speaking-start" onClick={stopRecording}>结束录音</button> : null}
        {phase === "permission" || phase === "preparing" ? <button type="button" className="speaking-secondary" onClick={() => reset(task)}>取消</button> : null}
        {phase === "review" ? <button type="button" className="speaking-secondary" onClick={() => reset(task)}>同题重练</button> : null}
        {phase === "ready" ? <p>录音结束可先回听，再选择是否发送给 AI。</p> : null}
        {error && phase !== "review" ? <p className="speaking-error" role="alert">{error}</p> : null}
      </aside>
    </div>
    <input hidden ref={recordingInput} type="file" accept="audio/*,.m4a,.webm,.opus" onChange={(event) => {
      const file = event.currentTarget.files?.[0];
      event.currentTarget.value = "";
      if (file) loadRecordingFile(file);
    }} />
    {phase === "review" ? <section className="speaking-review" aria-labelledby="speaking-review-title">
      <h2 id="speaking-review-title" ref={reviewHeading} tabIndex={-1}>回听与 AI 反馈</h2>
      {/* The transcript becomes available below after the learner submits their recording. */}
      {recordingUrl ? <div className="speaking-replay">
        {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
        <audio key={recordingUrl} ref={replayPlayer} src={recordingUrl} preload="metadata" aria-label="我的口语录音"
          onLoadedMetadata={(event) => void loadReplayMetadata(event.currentTarget)}
          onDurationChange={(event) => syncReplay(event.currentTarget)}
          onTimeUpdate={(event) => syncReplay(event.currentTarget)}
          onSeeked={(event) => syncReplay(event.currentTarget)}
          onPlay={() => { stopDemo(); setDemoLoading(false); setPlaying(true); }}
          onPause={() => setPlaying(false)}
          onEnded={(event) => { syncReplay(event.currentTarget); setPlaying(false); }} />
        <button type="button" className="speaking-secondary" onClick={toggleReplay}>{playing ? "暂停" : "播放录音"}</button>
        <div className="speaking-replay-timeline">
          <input type="range" aria-label="录音回听进度" min={0} max={recordingDuration} step="any"
            value={Math.min(playbackPosition, recordingDuration)} disabled={recordingDuration <= 0}
            aria-valuetext={`${formatTime(playbackPosition)} / ${recordingDuration ? formatTime(recordingDuration) : "时长未知"}`}
            onChange={(event) => seekReplay(event.currentTarget.valueAsNumber)} />
          <div><span>{formatTime(playbackPosition)}</span><span>{recordingDuration ? formatTime(recordingDuration) : "–:–"}</span></div>
        </div>
        {replayError ? <p className="speaking-error" role="alert">{replayError}</p> : null}
      </div> : null}
      {(!feedback || feedback.practiceOnly) && !needsCredits ? <button type="button" className="speaking-start" disabled={sending} onClick={() => void getFeedback()}>{sending ? "正在转写和批改…" : error || feedback?.practiceOnly ? "重试 AI 反馈" : "提交录音，获取 AI 反馈"}</button> : null}
      {credits ? <div className="speaking-credit-options">
        {needsLogin ? <>
          <p>注册或登录后，每天可免费 AI 批改 1 次。</p>
          <a ref={(element) => { creditAction.current = element; }} href="/" target="_blank" rel="noopener" className="speaking-secondary">去首页注册或登录</a>
        </> : <>
          {balance ? <p aria-live="polite">今日免费 {balance.freeRemaining}/1 次 · 其他可用 {balance.savedRemaining} 次</p> : null}
          {credits.available ? <form action="/api/speaking/credits" method="post" target="_blank" rel="noopener">
            <button ref={(element) => { creditAction.current = element; }} type="submit" className="speaking-secondary">{speakingPackLabel}</button>
          </form> : null}
          <button ref={credits.available ? undefined : (element) => { creditAction.current = element; }} type="button" className="speaking-dialog-dismiss" onClick={() => void refreshCredits()}>刷新次数</button>
          {credits.available ? <p className="speaking-payment-note">爱发电留言可留空。付款后，次数发放到当前 CET通 账号。</p> : null}
        </>}
      </div> : null}
      {error ? <p className="speaking-error" role="alert">{error}</p> : null}
      {feedback?.practiceOnly ? <p role="status">已完成英语转写。个性化批改暂未返回，下面是本题的练习参考，本次未扣除次数。</p> : null}
      {feedback ? <div className="speaking-feedback">
        {feedback.covered ? <div><h3>{task.kind === "reading" ? "读到的内容" : "已答到的要点"}</h3><p>{feedback.covered}</p></div> : null}
        <div><h3>{feedback.practiceOnly ? "本题练习提示" : task.kind === "reading" ? "下一遍怎么读" : "下一次可以改进"}</h3>
          <ul>{feedback.improvements.map((tip) => <li key={tip}>{tip}</li>)}</ul>
        </div>
        <div className="speaking-next-line"><h3>{task.kind === "reading" ? "跟读练习" : "试着这样说"}</h3>
          <ol lang="en">{feedback.practiceLines.map((line) => <li key={line}>{line}</li>)}</ol>
          <button type="button" className="speaking-secondary" disabled={demoLoading} onClick={() => {
            const spokenText = feedback.practiceLines.join(" ");
            void playDemo("feedback", { practiceText: spokenText, speechProof: feedback.speechProof }, spokenText);
          }}>{demoLoading && demoTarget === "feedback" ? "正在准备跟练音频…" : "▶ 听跟练示范"}</button>
          {/* The sentences read in the audio are displayed immediately above. */}
          {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
          <audio ref={feedbackPlayer} hidden={!demoUrl || demoTarget !== "feedback"} controls preload="metadata" aria-label="跟练示范录音"
            onPlay={() => { setDemoError(""); replayPlayer.current?.pause(); demoPlayer.current?.pause(); window.speechSynthesis?.cancel(); }} />
          {demoError && demoTarget === "feedback" ? <p role="status">{demoError}</p> : null}
        </div>
      </div> : null}
      {transcript ? <details><summary>查看英语转写</summary><p lang="en">{transcript}</p></details> : null}
      <dialog ref={reviewDialog} className="speaking-review-dialog" aria-labelledby="speaking-complete-title" aria-describedby="speaking-complete-caption">
        <h2 id="speaking-complete-title">录音完成</h2>
        <p id="speaking-complete-caption">可以现在回听，也可以把这段录音交给 AI 批改。</p>
        <div className="speaking-dialog-actions">
          <button type="button" className="speaking-secondary" onClick={() => openReview("play")}>回听录音</button>
          <button type="button" className="speaking-start" onClick={() => openReview("feedback")}>AI 批改</button>
        </div>
        <button type="button" className="speaking-dialog-dismiss" onClick={() => openReview()}>稍后</button>
      </dialog>
    </section> : null}
  </main>;
}
