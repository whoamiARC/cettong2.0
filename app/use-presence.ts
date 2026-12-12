import { useEffect, useRef, useState } from "react";
import { preload } from "react-dom";
import { ACTIVE_WINDOW_MINUTES } from "@/lib/presence-cookie";

const communityStatsUrl = "/api/community/stats";

export function usePresence(showsLearnerCounts: boolean) {
  const lastRead = useRef(0);
  const [learnerCounts, setLearnerCounts] = useState<{ activeLearners: number | null; registeredUsers: number | null; windowMinutes: number; stale?: boolean; measuredAt?: number }>({
    activeLearners: null, registeredUsers: null, windowMinutes: ACTIVE_WINDOW_MINUTES,
  });
  if (showsLearnerCounts && learnerCounts.registeredUsers === null) {
    preload(communityStatsUrl, { as: "fetch", crossOrigin: "anonymous" });
  }
  useEffect(() => {
    if (!showsLearnerCounts) return;
    const controller = new AbortController();
    let pending = false;
    async function refreshCounts() {
      if (pending || document.visibilityState !== "visible" || Date.now() - lastRead.current < 30_000) return;
      pending = true;
      try {
        const response = await fetch(communityStatsUrl, { signal: controller.signal });
        if (!response.ok) return;
        const counts = await response.json<typeof learnerCounts>();
        const { activeLearners, registeredUsers, windowMinutes } = counts;
        if (!controller.signal.aborted
          && ((typeof activeLearners === "number" && Number.isSafeInteger(activeLearners) && activeLearners >= 0)
            || (activeLearners === null && counts.stale === true && Number.isSafeInteger(counts.measuredAt)))
          && typeof registeredUsers === "number" && Number.isSafeInteger(registeredUsers) && registeredUsers >= 0
          && Number.isSafeInteger(windowMinutes) && windowMinutes > 0) {
          lastRead.current = Date.now();
          setLearnerCounts(counts);
        }
      } catch { /* Keep the last successful count during a network interruption. */ }
      finally { pending = false; }
    }
    void refreshCounts();
    const timer = window.setInterval(refreshCounts, 60_000);
    document.addEventListener("visibilitychange", refreshCounts);
    return () => {
      window.clearInterval(timer);
      controller.abort();
      document.removeEventListener("visibilitychange", refreshCounts);
    };
  }, [showsLearnerCounts]);

  useEffect(() => {
    const controller = new AbortController();
    let postedAt = 0;
    let pending = false;
    let retry = 0;
    async function heartbeat() {
      if (document.visibilityState !== "visible" || pending || Date.now() - postedAt < 9 * 60_000) return;
      window.clearTimeout(retry);
      pending = true;
      try {
        const response = await fetch("/api/presence?heartbeat=1", { method: "POST", signal: controller.signal });
        if (!response.ok) throw new Error();
        postedAt = Date.now();
      } catch {
        if (!controller.signal.aborted) retry = window.setTimeout(heartbeat, 30000);
      } finally { pending = false; }
    }
    const initial = window.setTimeout(heartbeat, 750);
    const timer = window.setInterval(heartbeat, 10 * 60_000);
    document.addEventListener("visibilitychange", heartbeat);
    return () => {
      controller.abort();
      window.clearTimeout(initial);
      window.clearTimeout(retry);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", heartbeat);
    };
  }, []);

  return learnerCounts;
}
