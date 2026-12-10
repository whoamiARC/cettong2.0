import { ExamPackCard } from "./exam-pack-card";
import { type ReactNode, type Ref } from "react";
import { useSupportExposure } from "./use-homepage-stats";

type CommunityActionsProps = { onCopyGroup: () => void };
const appreciationCode = "/community/cettong-appreciation-code.png";

export function CommunityShortcuts({ children, onOpenAppreciation, packUrl }: { children?: ReactNode; onOpenAppreciation: () => void; packUrl?: string }) {
  const support = useSupportExposure();

  return <div className="community-shortcuts">
    {packUrl ? <ExamPackCard /> : <section id="wechat-appreciation" ref={support} className="home-appreciation" aria-labelledby="home-appreciation-title">
      <div className="home-appreciation-copy">
        <span className="home-appreciation-label">
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
            <path d="M12 21.1 3.5 13a5.6 5.6 0 0 1 7.9-8l.6.6.6-.6a5.6 5.6 0 0 1 7.9 8L12 21.1Z" />
          </svg>
          微信个人赞赏
        </span>
        <h2 id="home-appreciation-title"><span>愿你考的都会，</span><span>蒙的都对！</span></h2>
        <p>如果你觉得这个网站帮助到了你，欢迎打赏主播，服务器和域名都是我自费的，感谢你让CET通能够长久地维护下去，帮助到更多人。</p>
        <div className="home-appreciation-actions">
          <button className="appreciation-action" type="button" aria-haspopup="dialog" aria-controls="wechat-appreciation-dialog" onClick={onOpenAppreciation}>微信赞赏 <span aria-hidden="true">↗</span></button>
          <small>随心赞赏 · 核心学习功能免费</small>
        </div>
      </div>
      <button className="home-appreciation-code" type="button" aria-label="放大微信赞赏码" aria-haspopup="dialog" aria-controls="wechat-appreciation-dialog" onClick={onOpenAppreciation}>
        <strong>微信赞赏码</strong>
        <img src={appreciationCode} alt="" width={488} height={488} fetchPriority="high" />
      </button>
    </section>}
    {children}
  </div>;
}

export function AppreciationDialog({ dialogRef }: { dialogRef: Ref<HTMLDialogElement> }) {
  return (
    <dialog ref={dialogRef} id="wechat-appreciation-dialog" className="appreciation-dialog" aria-labelledby="appreciation-dialog-title">
      <form method="dialog"><button className="appreciation-dialog-close" type="submit" aria-label="关闭赞赏码">×</button></form>
      <h2 id="appreciation-dialog-title">微信赞赏 CET通</h2>
      <img className="appreciation-qr" src={appreciationCode} alt="CET通的微信个人赞赏码" width={488} height={488} loading="lazy" />
      <p>用微信扫一扫，或保存图片后从相册选取。</p>
      <a className="appreciation-action" href={appreciationCode} download="CET通赞赏码.png">保存赞赏码</a>
    </dialog>
  );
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
