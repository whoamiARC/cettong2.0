import type { MouseEvent } from "react";
import { ListeningExample, ReadingExample, VocabularyExample } from "./worked-examples";

type Exam = "CET-4" | "CET-6";
type QuestionRow = { title: string; questions: number; weight: number };
type PaperSection = { title: string; minutes: number; weight: number; rows: QuestionRow[] };

const listening = {
  "CET-4": [
    { title: "短篇新闻", questions: 7, weight: 7 },
    { title: "长对话", questions: 8, weight: 8 },
    { title: "听力篇章", questions: 10, weight: 20 },
  ],
  "CET-6": [
    { title: "长对话", questions: 8, weight: 8 },
    { title: "听力篇章", questions: 7, weight: 7 },
    { title: "讲话、报道或讲座", questions: 10, weight: 20 },
  ],
} satisfies Record<Exam, QuestionRow[]>;

const sections = [
  { id: "guide-paper", name: "试卷与分值" },
  { id: "guide-rules", name: "考试规则" },
  { id: "guide-plan", name: "备考计划" },
  { id: "guide-methods", name: "各题型方法" },
  { id: "guide-examples", name: "原创例题" },
];

const methods = [
  { title: "听力", focus: "用信号词跟住事件变化", drill: "第一遍按考试节奏听一遍并随听随涂。复盘时只重听失分句，记下谁、做了什么、为什么，再比对选项。四级新闻先抓事件和结果，六级讲座先听中心观点，再听例子支持了哪一点。", check: "标记自己是漏听转折、没认出同义替换，还是把人物、数字听反了。", section: "listening" },
  { title: "仔细阅读", focus: "先锁定题干对象，再找原文证据", drill: "圈出题干里的对象和关系词，回原文找对应句及其前后句。两个选项都像答案时，核对它们有没有扩大范围、倒置因果或把作者的限定删掉。", check: "每道错题写出一条证据，并说明最像正确答案的干扰项错在哪。", section: "reading" },
  { title: "长篇匹配", focus: "优先处理带独特线索的陈述", drill: "先看题目，圈出专名、数字和少见概念。定位到段落之后，再看改写是否保留同一个对象和关系。熟悉的单词只负责导航，语义一致才是判断依据。", check: "计时记录卡在哪一条。第二遍只回头处理犹豫项，避免反复从头通读。", section: "matching" },
  { title: "选词填空", focus: "先用词性缩小范围", drill: "先看空格两侧是主语、谓语、修饰语还是固定搭配，再用时态、单复数和上下文淘汰选项。先拿有把握的空，最后回看剩下的词。", check: "做完用一句话说清楚每个答案为什么既符合语法又符合句意。", section: "cloze" },
  { title: "写作", focus: "每段只推进一个任务", drill: "练习时用 3–5 分钟读题和列提纲，留 3–5 分钟检查。主体段写出观点、理由和具体例子。读题时确认题目要求的是表态、分析现象，还是提出方案。", check: "最后检查是否回应题干、段落是否各有重点，以及主谓一致和拼写。", section: "writing" },
  { title: "翻译", focus: "先搭英文主干，再补细节", drill: "先确认每句是谁做了什么，将长中文句拆成两句也可以。碰到不熟的文化或科技术语，先用准确的简明描述表达核心含义。", check: "译完从中文倒查一遍，核对人物、时间、数量和原文中有无被漏掉的因果关系。", section: "translation" },
];

const plans = [
  { title: "还有 4 周", steps: ["第 1 周做整套诊断，记下各模块正确率、用时和错因。", "第 2 周补最弱的两个模块，每天练完当日复盘。", "第 3 周按题型限时，加入写作和翻译的检查时间。", "第 4 周做完整模拟，按正式顺序和答题卡节奏练习。"] },
  { title: "还有 7 天", steps: ["前 2 天集中练一个听力题型和一个阅读题型。", "第 3–5 天做限时套卷，答完优先改耗时最多的环节。", "最后 2 天复盘高频错因，练一次作文提纲和翻译拆句，确认考试用品。"] },
  { title: "只剩 1 天", steps: ["复听一小段做过的材料，确认能跟上语速和涂卡节奏。", "再看一篇熟悉的阅读，复习自己最常见的干扰项。", "收好证件和文具，按校内通知确认听力设备与路线，留足休息时间。"] },
];

function jumpToSection(event: MouseEvent<HTMLAnchorElement>) {
  const heading = document.getElementById(event.currentTarget.hash.slice(1));
  if (!heading) return;
  event.preventDefault();
  heading.focus({ preventScroll: true });
  heading.scrollIntoView({ block: "start" });
}

export default function ExamGuide({ exam, onExamChange }: { exam: Exam; onExamChange: (exam: Exam) => void }) {
  const level = exam === "CET-4" ? "四级" : "六级";
  const listeningMinutes = exam === "CET-4" ? 25 : 30;
  const paper: PaperSection[] = [
    { title: "写作", minutes: 30, weight: 15, rows: [{ title: "短文写作", questions: 1, weight: 15 }] },
    { title: "听力", minutes: listeningMinutes, weight: 35, rows: listening[exam] },
    { title: "阅读", minutes: 40, weight: 35, rows: [
      { title: "选词填空", questions: 10, weight: 5 },
      { title: "长篇匹配", questions: 10, weight: 10 },
      { title: "仔细阅读", questions: 10, weight: 20 },
    ] },
    { title: "翻译", minutes: 30, weight: 15, rows: [{ title: "段落汉译英", questions: 1, weight: 15 }] },
  ];

  return <div className="exam-guide">
    <header className="exam-guide-hero">
      <div><h1>四六级备考指南</h1><p>看懂试卷怎么计分，按自己的备考时间选计划，再用例题练一遍。</p></div>
      <nav aria-label="备考指南目录">
        {sections.map(({ id, name }) => <a key={id} href={"#" + id} onClick={jumpToSection}>{name}</a>)}
      </nav>
    </header>

    <section className="exam-guide-panel" aria-labelledby="guide-paper">
      <div className="exam-guide-heading">
        <h2 id="guide-paper" tabIndex={-1}>试卷与分值</h2>
        <div className="exam-guide-levels" role="group" aria-label="选择试卷级别">
          <button type="button" aria-pressed={exam === "CET-4"} onClick={() => onExamChange("CET-4")}>四级</button>
          <button type="button" aria-pressed={exam === "CET-6"} onClick={() => onExamChange("CET-6")}>六级</button>
        </div>
      </div>
      <p className="exam-guide-total"><strong>{level}笔试</strong><span>57 题</span><span>{100 + listeningMinutes} 分钟</span><span>报道总分 710</span></p>
      <div className="exam-guide-weights" aria-label="各模块分值比例">
        {paper.map(({ title, weight }) => <div key={title} style={{ flexGrow: weight }}><span>{title}</span><b>{weight}%</b></div>)}
      </div>
      <table className="exam-guide-table">
        <caption className="sr-only">{level}笔试各题型题数和分值比例</caption>
        <thead><tr><th scope="col">题型</th><th scope="col">题数</th><th scope="col">占比</th></tr></thead>
        {paper.map(({ title, minutes, rows }) => <tbody key={title}>
          <tr className="exam-guide-table-group"><th colSpan={3} scope="rowgroup">{title} <span>{minutes} 分钟</span></th></tr>
          {rows.map(({ title: rowTitle, questions, weight }) => <tr key={rowTitle}><th scope="row">{rowTitle}</th><td>{questions}</td><td>{weight}%</td></tr>)}
        </tbody>)}
      </table>
      <p className="exam-guide-note"><b>425 分怎么算？</b> 四六级笔试成绩采用常模换算，官方不设统一及格线。英语四级达到 425 分是报考英语六级的条件之一。平时用正确率、用时和错因跟踪进步，别把卷面比例直接换算成每道题的报道分。</p>
      <p className="exam-guide-sources">官方依据 <a href="https://cet.neea.edu.cn/xhtml1/folder/16113/1586-1.htm" target="_blank" rel="noopener noreferrer">笔试结构 ↗</a><a href="https://cet.neea.edu.cn/html1/folder/19081/5124-1.htm" target="_blank" rel="noopener noreferrer">分数解释 ↗</a><a href="https://cet.neea.edu.cn/xhtml1/report/16123/180-1.htm" target="_blank" rel="noopener noreferrer">报考资格 ↗</a></p>
    </section>

    <section className="exam-guide-panel" aria-labelledby="guide-rules">
      <h2 id="guide-rules" tabIndex={-1}>考试规则</h2>
      <ol className="exam-guide-checklist">
        <li><div><b>报考与入场</b><p>报名按学籍所在学校通知办理。按准考证规定时间到场，携带准考证和一致的身份证件。提前确认黑色签字笔、铅笔和考点要求的听力设备，手机等通讯设备按规定存放。</p></div></li>
        <li><div><b>拿到试卷</b><p>在监考员指示下检查试题册、答题卡和条形码，按要求填写、填涂信息并把条形码贴到答题卡 1 指定位置。</p></div></li>
        <li><div><b>先写作，再做听力</b><p>写作阶段不得翻阅试题册。听力边听边填涂，录音结束后马上停笔，监考员会当场回收答题卡 1。</p></div></li>
        <li><div><b>继续阅读和翻译</b><p>听监考员指令后再作答。检查答题卡 2 题号是否对齐，翻译写在指定区域。全部答案以答题卡为准。</p></div></li>
        <li><div><b>口试与成绩</b><p>先报名当次相应级别的笔试，才可报相应口试。口试场次按准考证执行，查分和电子成绩报告单以中国教育考试网当次公告为准。</p></div></li>
      </ol>
      <p className="exam-guide-sources">官方依据 <a href="https://cet.neea.edu.cn/html1/report/16123/186-1.htm" target="_blank" rel="noopener noreferrer">笔试注意事项 ↗</a><a href="https://cet.neea.edu.cn/html1/folder/16033/247-1.htm" target="_blank" rel="noopener noreferrer">考试介绍 ↗</a><a href="https://cet.neea.edu.cn/" target="_blank" rel="noopener noreferrer">当次通知 ↗</a></p>
    </section>

    <section className="exam-guide-panel" aria-labelledby="guide-plan">
      <h2 id="guide-plan" tabIndex={-1}>按剩余时间备考</h2>
      <div className="exam-guide-plans">
        {plans.map(({ title, steps }) => <article key={title}><h3>{title}</h3><ol>{steps.map((item) => <li key={item}>{item}</li>)}</ol></article>)}
      </div>
      <p className="exam-guide-note"><b>每天只有 30 分钟</b> 可以用 5 分钟回忆旧词、15 分钟做一个专项、10 分钟核对证据和记录错因。阅读限时练习可以先试「仔细阅读 18 分钟、长篇匹配 12 分钟、选词填空 7 分钟、检查 3 分钟」，按自己的正确率调整。</p>
    </section>

    <section className="exam-guide-panel" aria-labelledby="guide-methods">
      <h2 id="guide-methods" tabIndex={-1}>各题型怎么练</h2>
      <div className="exam-guide-methods">
        {methods.map(({ title, focus, drill, check, section }) => <details key={section}>
          <summary><b>{title}</b><span>{focus}</span></summary>
          <div><p><b>怎么练</b> {drill}</p><p><b>怎么检查</b> {check}</p><a className="exam-guide-action" href={"/practice?exam=" + exam + "&section=" + section}>练习{title} →</a></div>
        </details>)}
        <details><summary><b>背词</b><span>用主动回忆和搭配巩固</span></summary><div><p>先盖住释义在句子里回忆，核对后给词写一个短搭配。第二天重新回忆，答不出的词放进复习列表。</p><a className="exam-guide-action" href={"/vocabulary?exam=" + exam}>开始背词 →</a></div></details>
        <details><summary><b>口语</b><span>在限时内说清楚观点和理由</span></summary><div><p>录音练习时先讲清一个观点，加一个原因和一个具体例子。回听检查长停顿、断句和词尾，再用同一个话题重录一次。</p><a className="exam-guide-action" href={"/speaking?exam=" + exam}>练习口语 →</a></div></details>
      </div>
    </section>

    <section className="exam-guide-panel" aria-labelledby="guide-examples">
      <h2 id="guide-examples" tabIndex={-1}>原创例题与讲解</h2>
      <p>先做判断，再展开讲解。示例由 CET通 原创，用于练习方法。</p>
      <div className="exam-guide-methods">
        <details><summary><b>仔细阅读</b><span>从原文定位到排除选项</span></summary><div className="learn-article"><ReadingExample /></div></details>
        <details><summary><b>听力笔记</b><span>用转折和因果记录信息</span></summary><div className="learn-article"><ListeningExample /></div></details>
        <details><summary><b>词义辨析</b><span>在句子里区分 maintain、retain、sustain</span></summary><div className="learn-article"><VocabularyExample /></div></details>
      </div>
    </section>
  </div>;
}
