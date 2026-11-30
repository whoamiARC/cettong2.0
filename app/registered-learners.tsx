"use client";
import { useEffect, useState } from "react";

export default function RegisteredLearners() {
  const [total, setTotal] = useState<number | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    async function refresh() {
      if (document.visibilityState !== "visible") return;
      try {
        const response = await fetch("/api/community/stats", { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error();
        const data = await response.json() as { registeredUsers: number };
        if (Number.isSafeInteger(data.registeredUsers) && data.registeredUsers >= 0) setTotal(data.registeredUsers);
      } catch { if (!controller.signal.aborted) setTotal(null); }
    }
    void refresh();
    const timer = window.setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    return () => { controller.abort(); window.clearInterval(timer); document.removeEventListener("visibilitychange", refresh); };
  }, []);
  return <p className="registered-learners" title="当前已注册账号总数，每 30 秒更新"><span aria-hidden="true">↗</span> 已有 <b>{total === null ? "—" : total.toLocaleString("zh-CN")}</b> 位同学加入 CET通{total === null ? <small>正在读取人数</small> : null}</p>;
}
