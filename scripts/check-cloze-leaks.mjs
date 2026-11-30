// 选词填空质量检查。用法：npm run check:cloze
// 1) 正确答案（含词形变化，如 record/recorded）不得出现在原文里；
// 2) 每套题的答案字母不得呈规律排列（如 A、B、C、D、E）；
// 3) 原文空格数必须与题目数一致，每题答案必须在词库里，且一套内不重复。
import { approvedAiQuestions } from "../lib/approved-ai-practice.ts";

const stem = (word) => (word ?? "").toLowerCase().replace(/[^a-z]/g, "").replace(/(ing|ed|es|s|ly|e)$/, "");
const problems = [];
const sets = new Map();
for (const q of approvedAiQuestions) {
  if (q.sectionKey !== "cloze") continue;
  const key = `${q.exam}|${q.setTitle}`;
  sets.set(key, [...(sets.get(key) ?? []), q]);
}
let total = 0;
for (const [key, questions] of sets) {
  const context = questions[0].context ?? "";
  const tokens = context.split(/\s+/).filter((token) => !/\[\d+\]/.test(token));
  const blanks = context.match(/\[\d+\]/g) ?? [];
  if (blanks.length !== questions.length) problems.push([key, "空格数与题数不一致", `${blanks.length}/${questions.length}`]);
  const letters = [];
  for (const q of questions) {
    total += 1;
    const number = q.stem.match(/\[(\d+)\]/)?.[1] ?? q.stem.match(/^(\d+)\./)?.[1];
    const word = q.options.find((option) => option.label === q.answer)?.content;
    if (!word) { problems.push([q.id, "答案不在词库中", q.answer]); continue; }
    if (!number || !context.includes(`[${number}]`)) problems.push([q.id, "原文找不到对应空格", number ?? ""]);
    const hit = tokens.find((token) => stem(token).length > 2 && stem(token) === stem(word));
    if (hit) problems.push([q.id, "答案（或其变形）出现在原文", `${word} ~ ${hit}`]);
    letters.push(q.answer);
  }
  // 词库里的任何词（含干扰项）都不应以原形或变形出现在原文中
  for (const option of questions[0].options) {
    const hit = tokens.find((token) => stem(token).length > 2 && stem(token) === stem(option.content));
    if (hit && !questions.some((q) => q.options.find((o) => o.label === q.answer)?.content === option.content)) problems.push([key, "干扰项出现在原文", `${option.content} ~ ${hit}`]);
  }
  // 空格前的冠词 a / an 必须与答案首字母读音相符
  questions.forEach((q) => {
    const number = q.stem.match(/\[(\d+)\]/)?.[1] ?? q.stem.match(/^(\d+)\./)?.[1];
    const word = q.options.find((option) => option.label === q.answer)?.content ?? "";
    const article = context.match(new RegExp(`\\b(a|an|A|An)\\s+\\[${number}\\]`))?.[1]?.toLowerCase();
    if (article && (article === "an") !== /^[aeiou]/i.test(word)) problems.push([q.id, "冠词与答案不符", `${article} ${word}`]);
  });
  if (new Set(letters).size !== letters.length) problems.push([key, "一套内答案重复", letters.join("")]);
  const size = questions[0].options.length;
  const steps = letters.slice(1).map((letter, index) => (letter.charCodeAt(0) - letters[index].charCodeAt(0) + size) % size);
  if (letters.length >= 4 && (steps.every((step) => step === steps[0]) || steps.filter((step) => step === 1).length > steps.length / 2)) problems.push([key, "答案字母有规律", letters.join("")]);
}
console.log(JSON.stringify({ sets: sets.size, questions: total, problems: problems.length }));
for (const problem of problems) console.log(problem.join(" | "));
if (problems.length) process.exitCode = 1;
