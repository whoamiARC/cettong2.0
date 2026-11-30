import type { ReactNode } from "react";
import { trackHomepageEvent, useSupportExposure } from "./use-homepage-stats";

type CommunityActionsProps = { onCopyGroup: () => void };

export function CommunityShortcuts({ children, onCopyGroup }: { children?: ReactNode; onCopyGroup: () => Promise<boolean> }) {
  const support = useSupportExposure();
  async function copyHomeGroup() {
    if (await onCopyGroup()) trackHomepageEvent("qq_copy");
  }

  return <div className="community-shortcuts">
    <section ref={support} className="home-support" aria-labelledby="home-support-title">
      <svg className="home-support-heart" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
        <path d="M12 21.1 3.5 13a5.6 5.6 0 0 1 7.9-8l.6.6.6-.6a5.6 5.6 0 0 1 7.9 8L12 21.1Z" />
      </svg>
      <div className="home-support-copy">
        <h2 id="home-support-title">打赏作者</h2>
        <p>帮 CET通 分担服务器和域名费用。</p>
      </div>
      <div className="home-support-action">
        <a href="https://www.ifdian.net/a/iam_ARC" target="_blank" rel="noopener noreferrer" onClick={() => trackHomepageEvent("support_click")}>去爱发电打赏 <span aria-hidden="true">↗</span></a>
        <small>自愿支持 · 核心学习功能免费</small>
      </div>
    </section>
    <CommunityActions onCopyGroup={copyHomeGroup} />
    {children}
  </div>;
}

export default function CommunityActions({ onCopyGroup }: CommunityActionsProps) {
  return <section className="study-community" aria-labelledby="qq-community-title">
    <div className="study-community-copy">
      <h2 id="qq-community-title">QQ 交流群</h2>
      <span className="study-community-number">群号 <b>730715477</b></span>
    </div>
    <button type="button" onClick={onCopyGroup}>复制群号 <span aria-hidden="true">↗</span></button>
  </section>;
}
