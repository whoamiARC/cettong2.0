import { useEffect, useRef } from "react";
import { chinaDateKey } from "@/lib/date";
import type { HomepageEvent } from "@/lib/homepage-stats";

const sent: Partial<Record<HomepageEvent, string>> = {};
const pending: Partial<Record<HomepageEvent, string>> = {};

async function sendHomepageEvent(event: HomepageEvent, day: string) {
  try {
    for (const delay of [0, 600, 1500, 3000]) {
      if (delay) await new Promise<void>((resolve) => window.setTimeout(resolve, delay));
      const response = await fetch(`/api/community/homepage-event?event=${event}`, {
        method: "POST",
        keepalive: true,
      }).catch(() => null);
      if (response?.ok) {
        sent[event] = day;
        return;
      }
      if (response && response.status !== 409) return;
    }
  } finally {
    if (pending[event] === day) delete pending[event];
  }
}

export function trackHomepageEvent(event: HomepageEvent) {
  const day = chinaDateKey();
  if (sent[event] === day || pending[event] === day || (event === "support_view" && sent.support_click === day)) return;
  pending[event] = day;
  void sendHomepageEvent(event, day);
}

export function useSupportExposure() {
  const card = useRef<HTMLElement>(null);

  useEffect(() => {
    const element = card.current;
    if (!element || typeof IntersectionObserver === "undefined") return;
    let inView = false;
    let timer: number | undefined;
    let recorded = false;

    function updateTimer() {
      window.clearTimeout(timer);
      if (recorded || !inView || document.visibilityState !== "visible") return;
      timer = window.setTimeout(() => {
        if (document.visibilityState !== "visible") return;
        recorded = true;
        trackHomepageEvent("support_view");
        observer.disconnect();
      }, 1000);
    }

    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.intersectionRatio >= 0.5;
      updateTimer();
    }, { threshold: 0.5 });
    observer.observe(element);
    document.addEventListener("visibilitychange", updateTimer);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
      document.removeEventListener("visibilitychange", updateTimer);
    };
  }, []);

  return card;
}
