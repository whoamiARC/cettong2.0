"use client";
import { useCallback, useEffect, useRef, useState } from "react";

import { examPackIsActive, useExamPack } from "./exam-pack";

const SUPPORT_URL = "/#wechat-appreciation";
const STORAGE_KEY = "cettong-support-prompt";
const DAY = 86_400_000;
const SUBMITS_PER_PROMPT = 5;

type PromptState = { shown?: number; later?: number; supported?: number };

function readState(): PromptState {
  try { return JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "{}") || {}; } catch { return {}; }
}

function writeState(patch: PromptState) {
  try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...readState(), ...patch })); } catch { /* 存储不可用时只是不记频率 */ }
}

function allowed() {
  const state = readState();
  const now = Date.now();
  if (state.supported && now - state.supported < 30 * DAY) return false;
  if (state.later && now - state.later < 3 * DAY) return false;
  if (state.shown && now - state.shown < DAY) return false;
  return true;
}

/** 受益后的支持提示：下载完资料或做完一组题之后出现，每人每天最多一次。 */
export default function SupportPrompt() {
  const packActive = useExamPack();
  const [title, setTitle] = useState<string | null>(null);
  const openRef = useRef(false);
  const submits = useRef(0);

  const open = useCallback((nextTitle: string, delay: number) => {
    window.setTimeout(() => {
      if (examPackIsActive() || openRef.current || !allowed()) return;
      openRef.current = true;
      writeState({ shown: Date.now() });
      setTitle(nextTitle);
    }, delay);
  }, []);

  const close = useCallback((patch: PromptState) => {
    writeState(patch);
    openRef.current = false;
    setTitle(null);
  }, []);

  useEffect(() => {
    function onClick(event: MouseEvent) {
      const target = event.target instanceof Element ? event.target.closest("a,button") : null;
      if (!target || target.closest(".support-prompt")) return;
      const text = (target.textContent || "").replace(/\s+/g, "");

      if (target.closest(".question-footer")) {
        if (text.startsWith("完成本组") || text.startsWith("查看今日结果")) {
          submits.current = 0;
          open("这组题帮到你了吗？", 1200);
        } else if (text.startsWith("提交答案") || text.startsWith("完成并查看参考")) {
          submits.current += 1;
          if (submits.current >= SUBMITS_PER_PROMPT) {
            submits.current = 0;
            open("这组题帮到你了吗？", 1500);
          }
        }
        return;
      }

      const isBundleFile = target.tagName === "A" && Boolean(target.closest(".bundle-file-list"));
      const isDownload = text.includes("下载") && !text.includes("注册") && !text.includes("登录");
      if (isBundleFile || isDownload) open("这份资料帮到你了吗？", 2500);
    }
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [open]);

  if (!title || packActive) return null;
  return <aside className="support-prompt" aria-label="支持 CET通">
    <b>{title}</b>
    <p>CET通全部免费，服务器和域名由作者自费，靠同学们自愿支持维持。</p>
    <div>
      <a href={SUPPORT_URL} target="_blank" rel="noopener noreferrer" onClick={() => close({ supported: Date.now() })}>支持一下</a>
      <button type="button" onClick={() => close({ later: Date.now() })}>下次再说</button>
    </div>
  </aside>;
}
