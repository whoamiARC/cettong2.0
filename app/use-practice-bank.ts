import { useEffect, useRef, useState } from "react";
import { preload } from "react-dom";
import type { PracticeQuestion } from "@/lib/practice-content";
import { unpackPracticeBank, type BankPayload } from "@/lib/practice-snapshot";

const practiceBankUrl = process.env.NEXT_PUBLIC_PRACTICE_REVISION
  ? `/practice-data/snapshots/repeat-v1/${process.env.NEXT_PUBLIC_PRACTICE_REVISION}.json`
  : "/api/practice/bank";

export function usePracticeBank(questionBankRequired: boolean) {
  if (questionBankRequired) preload(practiceBankUrl, { as: "fetch", crossOrigin: "anonymous" });
  const [questionBank, setQuestionBank] = useState<PracticeQuestion[]>([]);
  const questionBankRevisionRef = useRef("");
  const [questionBankError, setQuestionBankError] = useState("");
  const lastCheck = useRef(0);

  useEffect(() => {
    if (!questionBankRequired) return;
    const controller = new AbortController();
    let refreshing = false;
    let retryTimer = 0;
    let retryDelay = 1000;
    async function refreshBank() {
      if (questionBankRevisionRef.current && Date.now() - lastCheck.current < 25_000) return;
      if (document.visibilityState !== "visible" || refreshing) return;
      window.clearTimeout(retryTimer);
      refreshing = true;
      const loadedRevision = questionBankRevisionRef.current;
      try {
        const endpoint = !loadedRevision ? practiceBankUrl
          : process.env.NEXT_PUBLIC_PRACTICE_REVISION ? "/practice-data/revision.json" : "/api/practice/bank?revision=1";
        let response = await fetch(endpoint, { cache: loadedRevision ? "no-store" : "default", signal: controller.signal });
        // A tab still running a previous deploy may reference an asset no longer published.
        if (!response.ok && !loadedRevision && endpoint !== "/api/practice/bank") {
          response = await fetch("/api/practice/bank", { signal: controller.signal });
        }
        if (!response.ok) throw new Error();
        const data = await response.json() as BankPayload;
        if (controller.signal.aborted) return;
        if (!data.revision) throw new Error();
        if (loadedRevision) {
          const writtenDraft = document.querySelector<HTMLTextAreaElement>(".writing-answer textarea")?.value.trim();
          if (loadedRevision !== data.revision && !writtenDraft) window.location.reload();
        } else {
          const questions = unpackPracticeBank(data);
          questionBankRevisionRef.current = data.revision;
          setQuestionBank(questions);
          setQuestionBankError("");
        }
        lastCheck.current = Date.now();
      } catch {
        if (!controller.signal.aborted && !loadedRevision) {
          setQuestionBankError("题库暂时没有加载完成，正在重试…");
          retryTimer = window.setTimeout(refreshBank, retryDelay);
          retryDelay = Math.min(10000, retryDelay * 2);
        }
      } finally { refreshing = false; }
    }
    void refreshBank();
    const timer = window.setInterval(refreshBank, 30000);
    document.addEventListener("visibilitychange", refreshBank);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.clearTimeout(retryTimer);
      document.removeEventListener("visibilitychange", refreshBank);
    };
  }, [questionBankRequired]);

  return { questionBank, questionBankError };
}
