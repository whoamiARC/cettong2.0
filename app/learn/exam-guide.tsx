import "./exam-guide.css";
import type { MouseEvent } from "react";
import { ListeningExample, ReadingExample, VocabularyExample } from "./worked-examples";
import { DayPlan, PackList, useGuideProgress } from "./study-session";
import { QuickQuiz } from "./quick-quiz";
import { SkillExamples } from "./skill-examples";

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
  { id: "guide-quiz", name: "随堂小测" },
  { id: "guide-plan", name: "备考计划" },
  { id: "guide-methods", name: "题型方法" },
  { id: "guide-examples", name: "原创例题" },
  { id: "guide-paper", name: "试卷与分值" },
  { id: "guide-rules", name: "考试规则" },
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
  { title: "还有 4 周", focus: "找到最值得补的一项", steps: [
    "第 1 周按考试顺序做一次模拟。每个题型记三项数据，答对几题、用了多久、为什么错。",
    "第 2 周每天集中补一个薄弱点。听不懂就做短句听写，读得慢就练题干定位，每次只改一个习惯。",
    "第 3 周把听力和阅读分别限时做完，每隔一天轮换练一篇写作或翻译。",
    "第 4 周再做整套模拟，对照第一周记录。把重复出现的错误整理成一页提醒。"] },
  { title: "还有 7 天", focus: "每天解决一个具体问题", steps: [
    "第 1 天做一次限时阅读，找出最拖时间的题型。第 2 天复听错题，标出答案在哪个转折后出现。",
    "第 3 天用同一组材料重练定位。第 4 天写一篇作文，把没有例子的观点补完整。",
    "第 5 天做一段翻译，回查数字、时态和逻辑。第 6 天连做各部分，练习听力同步涂卡。",
    "第 7 天只看反复出错的题，检查证件、文具和去考场的路线。"] },
  { title: "只剩 1 天", focus: "用熟悉的材料稳住节奏", steps: [
    "上午用 20 分钟复听一段旧材料，在纸上按题号写选项，练习漏掉一题后及时跟上下一题。",
    "下午用 30 分钟重做一篇阅读，给每个错项写一个排除理由。再用 10 分钟口述作文提纲。",
    "晚上回看三句自己译过的长句。检查否定、数量和时间是否漏掉，然后收好考试用品。",
    "睡前定好闹钟，确认入场截止时间，给路程和安检留出余量。"] },
];

function jumpToSection(event: MouseEvent<HTMLAnchorElement>) {
  const heading = document.getElementById(event.currentTarget.hash.slice(1));
  if (!heading) return;
  event.preventDefault();
  heading.focus({ preventScroll: true });
  heading.scrollIntoView({ block: "start" });
}

function ChapterHeading({ id, title }: { id: string; title: string }) {
  return <div className="exam-guide-heading">
    <h2 id={id} tabIndex={-1}>{title}</h2>
    <a className="guide-index-link" href="#guide-top" onClick={jumpToSection}>目录 ↑</a>
  </div>;
}

export default function ExamGuide({ exam, onExamChange, storageKey, day, onQuizAnswer }: { onQuizAnswer: () => void; storageKey: string; day: string; exam: Exam; onExamChange: (exam: Exam) => void }) {
  const progress = useGuideProgress(storageKey, day);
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
    <header className="exam-guide-hero" id="guide-top" tabIndex={-1}>
      <div><span className="guide-edition">{exam}  /  STUDY GUIDE</span>
        <h1>四六级备考指南</h1>
        <p>按时间选训练，用小测找易错点。</p>
      </div>
      <nav aria-label="备考指南目录">
        {sections.map(({ id, name }, i) => <a key={id} href={"#" + id} onClick={jumpToSection}><span aria-hidden="true">0{i + 1}</span>{name}</a>)}
      </nav>
    </header>

    <div className="guide-pair">
      <DayPlan exam={exam} progress={progress} />
      <QuickQuiz key={exam} exam={exam} onAnswer={onQuizAnswer} />
    </div>

    <section className="exam-guide-panel" aria-labelledby="guide-plan">
      <ChapterHeading id="guide-plan" title="按剩余时间备考" />
      <div className="exam-guide-plans">
        {plans.map(({ title, focus, steps }) => <article key={title}><h3>{title}</h3><strong>{focus}</strong><ol>{steps.map((item) => <li key={item}>{item}</li>)}</ol></article>)}
      </div>
      <div className="guide-timing">
        <h3>阅读 40 分钟怎么分？</h3><p>先按下面的节奏练一套阅读，再根据自己的用时调整。这是一种练习建议。</p>
        <ol>{[["仔细阅读", 18], ["长篇匹配", 12], ["选词填空", 7], ["检查涂卡", 3]].map(([name, minutes]) =>
          <li key={name}><b>{minutes} <small>分钟</small></b>{name}</li>)}</ol>
      </div>
    </section>

    <section className="exam-guide-panel" aria-labelledby="guide-methods">
      <ChapterHeading id="guide-methods" title="各题型怎么练" />
      <p className="guide-tip">{exam === "CET-4"
        ? "四级听力可以先练短篇新闻。听完第一句记下事件，接着只补原因和结果。再练占全卷 20% 的听力篇章。"
        : "六级听力可以先练讲话、报道或讲座，这部分占全卷 20%。每次听到例子，先记一个关键词，听完再写出它支持的观点。"}</p>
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
      <ChapterHeading id="guide-examples" title="原创例题与讲解" />
      <p>先做判断，再展开讲解。示例由 CET通 原创，用于练习方法。</p>
      <div className="exam-guide-methods">
        <details><summary><b>仔细阅读</b><span>从原文定位到排除选项</span></summary><div className="learn-article"><ReadingExample /></div></details>
        <details><summary><b>听力笔记</b><span>用转折和因果记录信息</span></summary><div className="learn-article"><ListeningExample /></div></details>
        <details><summary><b>词义辨析</b><span>在句子里区分 maintain、retain、sustain</span></summary><div className="learn-article"><VocabularyExample /></div></details>
        <SkillExamples />
      </div>
    </section>
    <div className="guide-pair">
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
        <p className="guide-score"><b>看懂成绩单</b> 听力满分 249，阅读满分 249，写作和翻译合计满分 212。</p>
        <p className="exam-guide-note"><b>425 分意味着什么？</b> 四六级笔试成绩采用常模换算，官方不设统一及格线。英语四级达到 425 分是报考英语六级的条件之一。平时用正确率、用时和错因跟踪进步，别把卷面比例直接换算成每道题的报道分。</p>
        <p className="exam-guide-sources">官方依据 <a href="https://cet.neea.edu.cn/xhtml1/folder/16113/1586-1.htm" target="_blank" rel="noopener noreferrer">笔试结构 ↗</a><a href="https://cet.neea.edu.cn/html1/folder/19081/5124-1.htm" target="_blank" rel="noopener noreferrer">分数解释 ↗</a><a href="https://cet.neea.edu.cn/xhtml1/report/16123/180-1.htm" target="_blank" rel="noopener noreferrer">报考资格 ↗</a></p>
      </section>

      <section className="exam-guide-panel" aria-labelledby="guide-rules">
        <ChapterHeading id="guide-rules" title="考试规则" />
        <PackList progress={progress} />
        <ol className="exam-guide-checklist">
          <li><div><b>报考与入场</b><p>报名按学籍所在学校通知办理。按准考证规定时间到场，携带准考证和一致的身份证件。提前确认黑色签字笔、铅笔和考点要求的听力设备，手机等通讯设备按规定存放。</p></div></li>
          <li><div><b>拿到试卷</b><p>在监考员指示下检查试题册、答题卡和条形码，把条形码贴到答题卡 1 指定框内。试题册背面和两张答题卡都要填写个人信息，核对准考证号填涂位置。</p></div></li>
          <li><div><b>先写作，再做听力</b><p>作文题在试题册背面，写作阶段不得翻阅试题册。作文和翻译用黑色签字笔书写。听力边听边填涂，录音结束后马上停笔，监考员会当场回收答题卡 1。</p></div></li>
          <li><div><b>继续阅读和翻译</b><p>听监考员指令后再作答。检查答题卡 2 题号是否对齐，翻译写在指定区域。全部答案以答题卡为准。</p></div></li>
          <li><div><b>口试与成绩</b><p>先报名当次相应级别的笔试，才可报相应口试。口试场次按准考证执行，查分和电子成绩报告单以中国教育考试网当次公告为准。</p></div></li>
        </ol>
        <p className="exam-guide-sources">官方依据 <a href="https://cet.neea.edu.cn/html1/report/16123/186-1.htm" target="_blank" rel="noopener noreferrer">笔试注意事项 ↗</a><a href="https://cet.neea.edu.cn/html1/folder/16033/247-1.htm" target="_blank" rel="noopener noreferrer">考试介绍 ↗</a><a href="https://cet.neea.edu.cn/" target="_blank" rel="noopener noreferrer">当次通知 ↗</a></p>
      </section>
    </div>
    <a href="#guide-top" className="guide-top-link" onClick={jumpToSection}>回到指南目录 ↑</a>
  </div>;
}
