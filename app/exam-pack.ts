"use client";

import { useSyncExternalStore } from "react";

export const examPackUrl = "https://ifdian.net/item/9de43d2ac7d811f19d5f52540025c377";
export const examPackStart = Date.parse("2026-12-10T00:00:00+08:00");
export const examPackEnd = Date.parse("2026-12-12T15:00:00+08:00");

export function examPackIsActive(now = Date.now()) {
  return now >= examPackStart && now < examPackEnd;
}

function subscribe(onChange: () => void) {
  let timer: number | undefined;
  function update() {
    window.clearTimeout(timer);
    const now = Date.now();
    onChange();
    if (now < examPackEnd) timer = window.setTimeout(update, Math.min((now < examPackStart ? examPackStart : examPackEnd) - now, 2_147_483_647));
  }
  update();
  window.addEventListener("pageshow", update);
  document.addEventListener("visibilitychange", update);
  return () => {
    window.clearTimeout(timer);
    window.removeEventListener("pageshow", update);
    document.removeEventListener("visibilitychange", update);
  };
}

export function useExamPack() {
  return useSyncExternalStore(subscribe, examPackIsActive, examPackIsActive);
}
