// 日常刷题质量检查。用法：npm run check:practice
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
  const tokens = context.match(/[a-z]+/gi) ?? [];
  const blanks = context.match(/\[\d+\]/g) ?? [];
  if (blanks.length !== questions.length) problems.push([key, "空格数与题数不一致", `${blanks.length}/${questions.length}`]);
  const letters = [];
  const bankWords = new Set(questions[0].options.map((option) => option.content.trim().toLowerCase()));
  for (const match of context.matchAll(/\[(\d+)\][\s\p{P}]*([a-z]+(?:['’-][a-z]+)*)/giu)) {
    if (bankWords.has(match[2].toLowerCase())) problems.push([key, "空号后紧跟词库选项", `[${match[1]}] ${match[2]}`]);
  }
  for (const [index, q] of questions.entries()) {
    total += 1;
    const number = q.stem.match(/\[(\d+)\]/)?.[1] ?? q.stem.match(/^(\d+)\./)?.[1];
    const word = q.options.find((option) => option.label === q.answer)?.content;
    if (!word) { problems.push([q.id, "答案不在词库中", q.answer]); continue; }
    if (q.context !== context || blanks[index] !== `[${number}]` || blanks.filter((blank) => blank === `[${number}]`).length !== 1) problems.push([q.id, "题目顺序与原文空格不一致", number ?? ""]);
    if (JSON.stringify(q.options) !== JSON.stringify(questions[0].options) || JSON.stringify(q.wordBank) !== JSON.stringify(q.options)) problems.push([q.id, "套内词库与选项不一致", ""]);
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
// 4) 所有题型：一套题的答案字母不得呈规律排列；每题答案必须是存在的选项
const allSets = new Map();
for (const q of approvedAiQuestions) {
  if (!q.options?.length) continue;
  if (!q.options.some((option) => option.label === q.answer)) problems.push([q.id, "答案不是有效选项", q.answer]);
  if (new Set(q.options.map((option) => option.content)).size !== q.options.length) problems.push([q.id, "选项内容重复", ""]);
  const key = `${q.exam}|${q.sectionKey}|${q.setTitle}`;
  allSets.set(key, [...(allSets.get(key) ?? []), q]);
}
const sequenceCount = {};
for (const [key, questions] of allSets) {
  const letters = questions.map((q) => q.answer);
  const size = questions[0].options.length;
  const steps = letters.slice(1).map((letter, index) => (letter.charCodeAt(0) - letters[index].charCodeAt(0) + size) % size);
  if (questions[0].sectionKey !== "cloze" && letters.length >= 3 && (steps.every((step) => step === steps[0]) || steps.filter((step) => step === 1).length > steps.length / 2)) problems.push([key, "答案字母有规律", letters.join("")]);
  const sequenceKey = `${questions[0].sectionKey}:${letters.join("")}`;
  sequenceCount[sequenceKey] = (sequenceCount[sequenceKey] ?? 0) + 1;
}
for (const [sequenceKey, count] of Object.entries(sequenceCount)) if (count >= 6) problems.push([sequenceKey, "多套题答案序列完全相同", String(count)]);
console.log(JSON.stringify({ allSets: allSets.size, clozeSets: sets.size, clozeQuestions: total, problems: problems.length }));
for (const problem of problems) console.log(problem.join(" | "));
if (problems.length) process.exitCode = 1;
