import { useEffect, useState } from "react";
import { studyStorage } from "@/lib/study-storage";

type Exam = "CET-4" | "CET-6";
const budgets = {
  15: [3, 8, 4],
  30: [5, 15, 10],
  60: [10, 30, 20],
} as const;
type Budget = keyof typeof budgets;
const topics = {
  reading: {
    name: "仔细阅读", prepare: "圈出题干中的人、事和限定词，先判断题目问原因还是结果。",
    practice: { 15: "限时做两道细节题，每题划出一句原文证据。", 30: "做一篇仔细阅读，先独立作答，再给犹豫题补证据。", 60: "限时做两篇阅读，记录每篇用时，再重做犹豫题。" },
    check: "找出最像答案的干扰项，写下它改了范围、对象还是因果。",
  },
  listening: {
    name: "听力", prepare: "快速扫选项，把选项之间不同的数字、地点或动作写下来。",
    practice: { 15: "完整听一段，边听边选，结束前不暂停。", 30: "连听两段，第一遍作答，第二遍只补转折前后的信息。", 60: "连续听完一组材料，随听随选，再精听没跟上的段落。" },
    check: "把错题句听写下来，对照原文标出没听清的连读，再跟读一次。",
  },
  matching: {
    name: "长篇匹配", prepare: "先扫陈述句，标出专名、年份和不常见的名词。",
    practice: { 15: "先做三道线索最明显的题，给对应段落写一个小标题。", 30: "限时做一篇匹配，找不到的先跳过，第二轮只扫未确认的线索。", 60: "完成两篇匹配，第二篇试着先读每段首尾句，比较两次耗时。" },
    check: "抄下一组题干和原文的同义表达，检查主语和时间是否都对应。",
  },
  cloze: {
    name: "选词填空", prepare: "给备选词标词性，把既能作名词又能作动词的词单独圈出。",
    practice: { 15: "挑三个空，先口头判断句中缺什么成分，再选词。", 30: "做一篇填空。先填有固定搭配的空，再按句意处理剩余选项。", 60: "练两篇填空，每个空写一个排除理由，第二篇尝试缩短用时。" },
    check: "把选词放回原句朗读，检查单复数、时态和上下文的感情色彩。",
  },
  writing: {
    name: "写作", prepare: "圈出题目要求的动作和写作对象，用一句英文写下中心观点。",
    practice: { 15: "写三句，依次给出主张、原因和一个校园里的例子。", 30: "写一个主体段和结尾，把一句空泛评价换成具体行动。", 60: "限时写完一篇短文。先列提纲，最后留出三分钟检查。" },
    check: "遮住题目，只读首尾句。能看出你回答的是什么问题吗？再查主谓一致。",
  },
  translation: {
    name: "翻译", prepare: "用斜线拆开长句，标出每一小句的主语、动作和时间。",
    practice: { 15: "翻译一个长句，先写英文主干，再补地点和目的。", 30: "翻译相邻的两到三句，注意每个代词具体指谁。", 60: "独立翻完一段，遇到生词先用简单英文解释，最后再润色。" },
    check: "只看英文回译一遍，对照原文逐个核对时间、数量和否定词。",
  },
};
type Topic = keyof typeof topics;
type Progress = { day: string; budget: Budget; topic: Topic; done: string[] };
const kit = ["准考证和所需身份证件", "黑色签字笔、铅笔和橡皮", "按考点要求备好听力设备", "核对校区、教室和入场时间"];

function restore(storageKey: string, day: string): Progress {
  try {
    const data = JSON.parse(studyStorage.getItem(storageKey) || "null");
    if (data?.day === day && typeof data.budget === "number" && Object.hasOwn(budgets, data.budget)
      && typeof data.topic === "string" && Object.hasOwn(topics, data.topic) && Array.isArray(data.done)) return data;
  } catch { /* A damaged checklist should not prevent access to the guide. */ }
  return { day, topic: "reading", budget: 30, done: [] };
}

export function useGuideProgress(storageKey: string, day: string) {
  const [entry, setEntry] = useState<{ key: string; data: Progress } | null>(null);
  const saved = entry?.key === storageKey && entry.data.day === day ? entry.data : null;
  useEffect(() => {
    // Wait until hydration so that the first render matches the public HTML.
    const timer = window.setTimeout(() => setEntry({ key: storageKey, data: restore(storageKey, day) }), 0);
    return () => window.clearTimeout(timer);
  }, [storageKey, day]);
  const topic = saved?.topic ?? "reading";
  const budget = saved?.budget ?? 30;
  function update(patch: Partial<Progress>) {
    const next = { ...(saved ?? restore(storageKey, day)), ...patch };
    setEntry({ key: storageKey, data: next });
    studyStorage.setItem(storageKey, JSON.stringify(next));
  }
  function checkbox(id: string) {
    const checked = saved?.done.includes(id) ?? false;
    return { type: "checkbox", checked, disabled: !saved, onChange: () => {
      if (saved) update({ done: checked ? saved.done.filter(item => item !== id) : [...saved.done, id] });
    } };
  }
  return { topic, budget, update, checkbox, ready: !!saved };
}
type Checklist = ReturnType<typeof useGuideProgress>;

export function DayPlan({ exam, progress }: { exam: Exam; progress: Checklist }) {
  const { topic, budget, update, checkbox, ready } = progress;
  const task = topics[topic];
  const steps = [task.prepare, task.practice[budget], task.check];
  const fields = steps.map((_, index) => checkbox(topic + "-" + budget + "-" + index));
  const done = fields.filter(field => field.checked).length;
  return <section className="exam-guide-panel guide-session" aria-labelledby="guide-today">
    <div className="exam-guide-heading">
      <h2 tabIndex={-1} id="guide-today">今天练什么？</h2>
      <span className="guide-progress" aria-live="polite">{done === 3 ? "已完成 ✓" : <>已完成 {done} / 3</>}</span>
    </div>
    <div className="guide-controls">
      <select aria-label="训练题型" disabled={!ready} value={topic} onChange={e => update({ topic: e.target.value as Topic })}>
        {Object.entries(topics).map(([key, item]) => <option key={key} value={key}>{item.name}</option>)}
      </select>
      <div className="exam-guide-levels" role="group" aria-label="今天可用的时间">
        {([15, 30, 60] as const).map(n => <button type="button" key={n} disabled={!ready} aria-pressed={budget === n} onClick={() => update({ budget: n })}>{n} 分钟</button>)}
      </div>
    </div>
    <div className="guide-steps">
      {steps.map((step, i) => <label key={i}>
        <input {...fields[i]} />
        <span><b>{["准备", "实练", "复盘"][i]}<small>{budgets[budget][i]} 分钟</small></b>{step}</span>
      </label>)}
    </div>
    <footer><small>本机记录，次日重置</small><a href={"/practice?exam=" + exam + "&section=" + topic}>练习{task.name} <span aria-hidden="true">→</span></a></footer>
  </section>;
}

export function PackList({ progress }: { progress: Checklist }) {
  return <fieldset className="guide-kit">
    <legend>出门前核对</legend>
    {kit.map((item, i) => <label key={item}><input {...progress.checkbox("pack-" + i)} />{item}</label>)}
    <small>按本级别在本机记录，次日重置。证件和设备要求以考点通知为准。</small>
  </fieldset>;
}
