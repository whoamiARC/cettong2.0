"use client";

type ResumeProps = { finished: boolean; onResume: () => void };

export function WordResumeButton({ finished, onResume }: ResumeProps) {
  return <button type="button" className="word-resume-button" onClick={onResume}>
    <span>{finished ? "退出浏览，返回今日完成页" : "退出浏览，继续背词"}</span>
    <span aria-hidden="true">→</span>
  </button>;
}

export default function WordBrowseNotice({ finished, onResume }: ResumeProps) {
  return <aside className="word-browse-banner" aria-label="当前浏览模式">
    <div className="word-browse-message" role="status" aria-live="polite">
      <span className="word-browse-label">仅浏览 · 不计进度</span>
      <strong>你现在处于浏览模式</strong>
      <p>只查看单词，不增加今日已背，也不更新掌握度。</p>
    </div>
    <div className="word-browse-resume">
      <WordResumeButton finished={finished} onResume={onResume} />
      <small>{finished ? "今日已完成，可返回后选择加练" : "回到进入浏览前的学习位置"}</small>
    </div>
  </aside>;
}
