"use client";

import { useEffect } from "react";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return <main className="launch-state"><section><span>!</span><h1>页面刚刚走神了</h1><p>你的学习记录不会因为这个页面错误而被主动清除。可以重新加载，或者先返回首页。</p><div><button onClick={reset}>重新加载</button><a href="/">返回真题首页</a></div></section></main>;
}
