import { useCallback, useEffect, useRef } from "react";
import type { WallPage } from "@/lib/message-wall-data";

export const MESSAGE_WALL_URL = "/api/community/messages";
export type WallSort = "newest" | "popular";
export type WallCursor = number | string;
export type WallRead = { promise: Promise<WallPage>; page?: WallPage };

export function wallPageUrl(sort: WallSort, cursor?: WallCursor) {
  const params = new URLSearchParams();
  if (sort === "popular") params.set("sort", sort);
  if (cursor !== undefined) params.set(sort === "popular" ? "cursor" : "before", String(cursor));
  const query = params.toString();
  return query ? `${MESSAGE_WALL_URL}?${query}` : MESSAGE_WALL_URL;
}

export async function fetchWallPage(url: string, signal: AbortSignal): Promise<WallPage> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal.addEventListener("abort", abort, { once: true });
  if (signal.aborted) abort();
  const timer = window.setTimeout(abort, 6500);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (response.status === 503) throw new Error("留言服务暂时不可用，请稍后再试。");
    if (!response.ok) throw new Error("留言暂时没有加载成功，请重试。");
    return await response.json() as WallPage;
  } catch (error) {
    if (controller.signal.aborted && !signal.aborted) throw new Error("这次读取超时了，点「重新加载」再试。");
    throw error;
  } finally {
    window.clearTimeout(timer);
    signal.removeEventListener("abort", abort);
  }
}

export function canReadAhead() {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return document.visibilityState === "visible" && !connection?.saveData
    && !["2g", "slow-2g"].includes(connection?.effectiveType ?? "");
}

export function startWallRead(url: string, controller: AbortController): WallRead {
  const read: WallRead = { promise: fetchWallPage(url, controller.signal) };
  void read.promise.then((page) => { read.page = page; }, () => {});
  return read;
}

export function useWallReadAhead(onHome: boolean, authReady: boolean, viewerId: string | null, warmComponent: () => Promise<unknown>) {
  const pending = useRef<{ viewerId: string | null; at: number; read: WallRead; controller: AbortController } | null>(null);
  const prepare = useCallback(() => {
    if (!authReady) return;
    if (pending.current?.viewerId === viewerId && Date.now() - pending.current.at < 20_000) return pending.current.read;
    pending.current?.controller.abort();
    const controller = new AbortController();
    void warmComponent().catch(() => {});
    const read = startWallRead(MESSAGE_WALL_URL, controller);
    pending.current = { viewerId, at: Date.now(), read, controller };
    void read.promise.catch(() => { if (pending.current?.read === read) pending.current = null; });
    return read;
  }, [authReady, viewerId, warmComponent]);

  const take = useCallback(() => {
    const read = prepare();
    pending.current = null;
    return read;
  }, [prepare]);

  useEffect(() => () => {
    pending.current?.controller.abort();
    pending.current = null;
  }, [authReady, viewerId]);

  useEffect(() => {
    if (!onHome || !authReady) return;
    const timer = window.setTimeout(() => {
      if (canReadAhead()) prepare();
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [authReady, onHome, prepare]);

  return { prepare, take };
}
