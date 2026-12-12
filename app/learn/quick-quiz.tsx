import { useRef, useState } from "react";

type Item = { skill: string; text: string; question: string; choices: [string, string, string]; answer: number; reason: string };
const quizzes: Record<"CET-4" | "CET-6", Item[]> = {
  "CET-4": [
    { skill: "阅读 · 限定词", text: "Most students who tried the new bus service arrived earlier, but a few saw no change.",
      question: "哪句话符合原文？", choices: ["所有乘车的同学都更早到校", "多数试乘的同学更早到校", "只有少数同学试过这趟车"], answer: 1,
      reason: "Most 限定了比例，who tried 限定了人群。a few 指到校时间没变的人，无法据此判断试乘总人数。" },
    { skill: "选词 · 词性", text: "The number of visitors rose ____ after the museum extended its opening hours.",
      question: "哪个词适合填在空格里？", choices: ["sharply", "sharpness", "sharpen"], answer: 0,
      reason: "rose 已经是谓语，空格说明涨幅，需要副词 sharply。sharpness 是名词，sharpen 是动词。" },
    { skill: "翻译 · 持续时间", text: "这座桥从 2019 年起一直对公众开放。",
      question: "哪种表达保留了“一直”这层意思？", choices: ["will open in 2019", "opened in 2019", "has been open since 2019"], answer: 2,
      reason: "opened 说明开放的动作发生在过去。has been open 把开放的状态从过去延续到现在，与 since 搭配。" },
    { skill: "写作 · 举例", text: "A shared study plan can help roommates stay on track.",
      question: "下面哪句最适合接着举例？", choices: ["Study plans are very useful.", "My roommate and I check each other’s word lists after dinner.", "Dorm rooms vary in size."], answer: 1,
      reason: "晚饭后互查词表写出了谁在何时做什么，能解释共同计划怎样落地。第一句只是重复评价，第三句偏离主题。" },
    { skill: "匹配 · 同义改写", text: "The college waived the entrance fee for first-year students.",
      question: "哪句陈述可以与这段匹配？", choices: ["New students could enter for free.", "All students paid a lower fee.", "Students had to book a place."], answer: 0,
      reason: "waived the entrance fee 对应 enter for free。减免对象限于一年级学生，原文也没提预约。" },
  ],
  "CET-6": [
    { skill: "阅读 · 因果边界", text: "Frequent library users tended to earn higher grades, though the survey did not establish causation.",
      question: "这项调查支持哪种结论？", choices: ["增加到馆次数一定会提分", "高分直接导致学生更常去图书馆", "到馆频率与成绩存在关联"], answer: 2,
      reason: "tended to 表明观察到一种趋势。though 后面明确说没有建立因果关系，两个方向都不能推定。" },
    { skill: "选词 · 逻辑关系", text: "The figures look convincing in isolation. ____, they become less impressive when adjusted for inflation.",
      question: "哪一个连接词合适？", choices: ["However", "Consequently", "Similarly"], answer: 0,
      reason: "前句说数字单看很有说服力，后句说扣除通胀后没那么突出。这里是转折，另外两项分别表示结果和相似。" },
    { skill: "翻译 · 比较关系", text: "与其扩大规模，这家企业更愿意提高现有设备的效率。",
      question: "哪种表达保留了原句的取舍？", choices: ["expand while improving efficiency", "improve efficiency rather than expand", "expand at the expense of efficiency"], answer: 1,
      reason: "rather than 后面放没有优先选择的动作。while 表示同时进行，at the expense of 则把牺牲的对象写反了。" },
    { skill: "写作 · 论证范围", text: "A pilot study involved 40 volunteers at one university.",
      question: "如何在论文中准确交代结论的局限？", choices: ["It proves the policy works everywhere.", "The sample rules out all bias.", "The findings may not apply to other campuses."], answer: 2,
      reason: "样本只来自一所学校，may not apply 恰好限制外推范围。研究规模和抽样方式都无法支持前两个绝对判断。" },
    { skill: "匹配 · 让步关系", text: "Despite a drop in production costs, retail prices remained largely unchanged.",
      question: "哪句陈述同时保留了两条信息？", choices: ["Retail prices fell as costs declined.", "Lower costs barely affected what shoppers paid.", "Consumers paid more as costs rose."], answer: 1,
      reason: "despite 提示两个变化不一致。生产成本下降，但消费者支付的价格基本不变，对应 barely affected。" },
  ],
};

export function QuickQuiz({ exam, onAnswer }: { exam: keyof typeof quizzes; onAnswer: () => void }) {
  const questions = quizzes[exam];
  const [answers, setAnswers] = useState<number[]>([]);
  const [index, setIndex] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const item = questions[index];
  const chosen = answers[index];
  const complete = answers.length === questions.length;
  const missed = questions.filter((q, i) => answers[i] !== q.answer);
  function advance() {
    if (complete) setAnswers([]);
    setIndex(complete ? 0 : index + 1);
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "start" });
  }
  return <section className="exam-guide-panel guide-quiz" aria-labelledby="guide-quiz">
    <div className="exam-guide-heading">
      <h2 id="guide-quiz" ref={heading} tabIndex={-1}>随堂小测</h2>
      <span className="guide-counter">{exam} <b>{index + 1}</b> / {questions.length}</span>
    </div>
    <div className="guide-prompt" aria-live="polite">
      <small>{item.skill}</small>
      <blockquote lang={/[一-龥]/.test(item.text) ? "zh" : "en"}>{item.text}</blockquote>
      <h3>{item.question}</h3>
    </div>
    <div className="guide-choices">
      {item.choices.map((choice, i) => <button type="button" key={i} aria-disabled={chosen !== undefined}
        data-result={chosen === undefined ? undefined : i === item.answer ? "correct" : i === chosen ? "wrong" : undefined}
        onClick={() => { if (chosen === undefined) { onAnswer(); setAnswers([...answers, i]); } }}>
        <span>{"ABC"[i]}</span>{choice}
      </button>)}
    </div>
    <div role="status">{chosen !== undefined && <div className="guide-feedback">
      <b>{chosen === item.answer ? "答对了" : "你选了 " + "ABC"[chosen] + "，正确答案是 " + "ABC"[item.answer]}</b>
      <p>{item.reason}</p>
      {complete && <p><b>本轮答对 {questions.length - missed.length} / {questions.length} 题。</b>{missed.length ? "建议复习「" + missed.map(q => q.skill).join("」「") + "」。" : "试试用自己的话解释每个干扰项。"}</p>}
    </div>}</div>
    <footer><small>原创自测，不计入刷题记录</small>{chosen !== undefined && <button type="button" onClick={advance}>{complete ? "再练一轮" : "下一题 →"}</button>}</footer>
  </section>;
}
