import { chinaDateKey } from "@/lib/date";
import { CommunityShortcuts } from "./community-actions";
import RegisteredLearners from "./registered-learners";

type StudyHomeProps = {
  exam: "CET-4" | "CET-6";
  ready: boolean;
  name?: string;
  date: string;
  questions: number;
  words: number;
  targets: { questions: number; words: number };
  activity: Record<string, number>;
  dueQuestions: number;
  dueWords: number;
  activeLearners?: number | null;
  lastCountAt?: number;
  registeredLearners?: number | null;
  activeWindowMinutes?: number;
  onPlan: () => void;
  onRegister: () => void;
  onOpenAppreciation: () => void;
  packUrl?: string;
};

export default function StudyHome(props: StudyHomeProps) {
  const { exam, ready, name, date, questions, words, targets, activity, dueQuestions, dueWords, onPlan, onRegister } = props;
  const { activeLearners = null, activeWindowMinutes = 15 } = props;
  const started = ready && Object.values(activity).some((count) => count > 0);
  const due = dueQuestions + dueWords;
  const completion = ready ? Math.round((
    Math.min(1, Math.max(0, questions) / Math.max(1, targets.questions)) +
    Math.min(1, Math.max(0, words) / Math.max(1, targets.words))
  ) * 50) : 0;
  const sections = [
    { key: "listening", label: "听力" }, { key: "cloze", label: "选词" },
    { key: "matching", label: "匹配" }, { key: "reading", label: "阅读" },
    { key: "translation", label: "翻译" }, { key: "writing", label: "写作" },
  ];
  const days = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(`${date}T12:00:00+08:00`);
    day.setUTCDate(day.getUTCDate() - 6 + index);
    const key = chinaDateKey(day);
    return { key, label: day.toLocaleDateString("zh-CN", { weekday: "short", timeZone: "Asia/Shanghai" }), count: ready ? activity[key] ?? 0 : 0 };
  });
  const practiceHref = `/practice?exam=${exam}${started ? "" : "&session=trial&section=reading"}`;

  return <div className="study-home">
    <header className="study-greeting">
      <div><p className="study-kicker">CET / LEARNING SPACE</p><h1>{name ? `${name}，欢迎回来。` : "今天，进入学习状态。"}</h1><div className="study-presence" role="status" title="按浏览器访客去重，包含未登录访客；不代表同时在线人数。"><i aria-hidden="true" /><span>当前活跃 <b>{activeLearners ?? "—"}</b> 人</span><small>最近 {activeWindowMinutes} 分钟活跃访客{activeLearners === null ? " · 等待统计" : ""}</small></div></div>
      <span className="study-date"><i aria-hidden="true" />{date.replace(/-/g, " / ")}</span>
    </header>

    <CommunityShortcuts key={props.packUrl ?? "appreciation"} packUrl={props.packUrl} onOpenAppreciation={props.onOpenAppreciation}>
      <RegisteredLearners total={props.registeredLearners ?? null} lastCountAt={props.lastCountAt} />
    </CommunityShortcuts>

    <div className="study-focus-grid">
      <section className="study-focus" aria-labelledby="study-focus-title">
        <div className="study-focus-meta"><span>{exam} / 每日练习</span><span className="study-free-label">免费开放 <i aria-hidden="true">↗</i></span></div>
        <div className="study-focus-copy"><h2 id="study-focus-title"><span>LEARN.</span><em>REPEAT.</em></h2><p>{started ? "接着上次的进度，继续自己的节奏。" : "从一组阅读开始。原创题，提交即看解析。"}</p></div>
        <div className="study-focus-actions"><a className="study-button study-button-lime" href={practiceHref}>{started ? "继续刷题" : "开始 3 题试练"}<span aria-hidden="true">↗</span></a><a className="study-focus-secondary" href="/speaking">练一道 AI 口语 <span aria-hidden="true">↗</span></a><a className="study-focus-secondary" href="/materials">浏览免费真题 <span aria-hidden="true">→</span></a></div>
        <nav className="study-subjects" aria-label="直接选择练习题型">{sections.map((section, index) => <a key={section.key} href={`/practice?exam=${exam}&section=${section.key}`}><span aria-hidden="true">0{index + 1}</span><b>{section.label}</b><i aria-hidden="true">↗</i></a>)}</nav>
      </section>

      <section className="study-plan" aria-labelledby="study-plan-title" aria-busy={!ready}>
        <header><div><p className="study-kicker">YOUR PACE</p><h2 id="study-plan-title">今日节奏</h2></div><div className="study-plan-dial" role="img" aria-label={ready ? `今日刷题与背词目标的平均完成度 ${completion}%` : "今日完成度正在加载"}><svg viewBox="0 0 64 64" aria-hidden="true"><circle className="dial-track" cx="32" cy="32" r="27" /><circle className="dial-value" cx="32" cy="32" r="27" pathLength="100" strokeDasharray={`${completion} 100`} transform="rotate(-90 32 32)" /></svg><span aria-hidden="true">{ready ? completion : "—"}{ready ? <small>%</small> : null}</span></div></header>
        {[{ label: "专项刷题", done: questions, total: targets.questions, unit: "题", href: "/practice" }, { label: "核心词汇", done: words, total: targets.words, unit: "词", href: "/vocabulary" }].map((task) => <a className="study-plan-item" key={task.label} href={task.href}>
          <div><span>{task.label}</span><span><b>{ready ? task.done : "—"}</b> / {task.total} {task.unit}</span></div>
          <progress value={ready ? Math.min(task.done, task.total) : 0} max={task.total} aria-label={`${task.label}完成进度`} />
        </a>)}
        <div className="study-plan-footer"><p className="study-plan-note">{ready && questions >= targets.questions && words >= targets.words ? "今天的目标已完成。做得不错，明天继续。" : "不必一次做完，适合自己的节奏就好。"}</p><button className="study-text-button" onClick={onPlan} aria-label="调整今日计划">调整计划 ↗</button></div>
      </section>
    </div>

    <a id="message-wall" className="wall-entrance" href="/message-wall">
      <span className="wall-entrance-icon" aria-hidden="true">✎</span>
      <span><strong>备考留言墙</strong><small>贴下今天的小进步，给一起备考的同学打气。</small></span>
      <span className="wall-entrance-action">去留言墙 <i aria-hidden="true">→</i></span>
    </a>

    <section className="study-guide-section" aria-labelledby="study-guide-title">
      <header><div><span>FREE STUDY GUIDES / 免费学习讲解</span><h2 id="study-guide-title">知道答案，也要知道为什么。</h2><p>读完整的原创例题、定位证据和排除过程，再把方法带回自己的练习。</p></div><a href="/learn">全部学习指南 →</a></header>
      <div className="study-guide-links">
        <a href="/learn/reading"><b>阅读：从原文定位到排除</b><span>看一篇自编短文，逐项核对因果和干扰选项。</span></a>
        <a href="/learn/listening"><b>听力：用转折和因果记笔记</b><span>用原创口播稿练习记录问题、变化和结果。</span></a>
        <a href="/learn/vocabulary"><b>背词：把词义放回句子</b><span>辨析易混词，并试着自己回忆和造句。</span></a>
      </div>
    </section>

    <section className="study-tools" aria-labelledby="study-tools-title">
      <div className="study-section-heading"><h2 id="study-tools-title">换个方式，继续进步。</h2><span>FIND YOUR FOCUS ↗</span></div>
      <div className="study-tools-grid">
        <a className="study-tool" href="/vocabulary"><span className="study-tool-icon" aria-hidden="true">Aa<span>VOCABULARY</span></span><h3>单词计划</h3><p>先回忆，再看释义。顺序或随机，按你的习惯来。</p><span className="study-tool-link">开始背词 <i aria-hidden="true">↗</i></span></a>
        <a className="study-tool" href="/review"><span className="study-tool-icon" aria-hidden="true">↺<span>REVISIT</span></span><h3>到期复习 {ready && due > 0 ? <small>{due} 项</small> : null}</h3><p>{!ready ? "正在整理你的复习安排。" : due ? `${dueQuestions} 道错题、${dueWords} 个单词到期了。回顾一次，让知识更牢。` : "把没弄懂的题和不熟的词，变成下一次的进步。"}</p><span className="study-tool-link">查看复习安排 <i aria-hidden="true">↗</i></span></a>
        <a className="study-tool study-tool-library" href="/materials"><span className="study-tool-icon" aria-hidden="true">↗<span>THE ARCHIVE</span></span><h3>真题资料库</h3><p>原卷、听力与解析按场次整理。全部真题资料免费开放。</p><span className="study-tool-link">查找免费资料 <i aria-hidden="true">↗</i></span></a>
      </div>
    </section>

    <section className="study-week" aria-labelledby="study-week-title">
      <div className="study-week-copy"><p className="study-kicker">KEEP SHOWING UP</p><h2 id="study-week-title">每一次，都算数。</h2><p>最近 7 天的练习、背词与资料学习记录。</p><a className="study-text-link" href="/heatmap">学习日历 <span aria-hidden="true">→</span></a><a className="study-text-link" href="/summary">学习总结 <span aria-hidden="true">→</span></a></div>
      <ol className="study-days">{days.map((day, index) => <li key={day.key}><span>{index === 6 ? "今天" : day.label}</span><div className={`${day.count ? "is-active" : ""} ${index === 6 ? "is-today" : ""}`} aria-label={`${day.key}，${ready ? `${day.count} 个学习动作` : "正在加载"}`}>{day.count ? "✓" : "·"}</div><small>{ready ? day.count ? `${day.count} 项` : "待点亮" : "—"}</small></li>)}</ol>
    </section>
    {!name ? <div className="study-save-note"><p><b>让进度，跟着你走。</b><span>免费注册后，可保存并同步学习档案。</span></p><button className="study-text-button" onClick={onRegister}>免费注册 <span aria-hidden="true">→</span></button></div> : null}
  </div>;
}
