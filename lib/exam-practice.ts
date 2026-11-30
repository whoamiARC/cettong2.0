import cet4 from "./content/cet4-exam-pack.json" with { type: "json" };
import cet6 from "./content/cet6-exam-pack.json" with { type: "json" };
import type { ApprovedAiPracticeQuestion } from "./approved-ai-practice.ts";
import type { PracticeSection } from "./practice-content.ts";

export const EXAM_PRACTICE_BATCH = "ai-original-2026-09-v4";
type Option = { label: string; content: string };
export type ExamPracticeSet = {
  id: string; exam: "CET-4" | "CET-6"; paper: number; title: string;
  sectionKey: PracticeSection; subtype: string; difficulty: 2 | 3;
  directions: string; context?: string; transcript?: string; wordBank?: Option[];
  rows: { stem: string; answer: string; explanation: string; options?: Option[] }[];
};
export type ExamPracticePack = { exam: "CET-4" | "CET-6"; sets: ExamPracticeSet[] };
const sections: Record<PracticeSection, string> = { listening: "听力理解", cloze: "选词填空", matching: "长篇阅读匹配", reading: "仔细阅读", translation: "段落翻译", writing: "写作训练" };
const listeningLabels: Record<string, string> = { news: "短篇新闻", conversation: "长对话", passage: "听力篇章", lecture: "讲话与讲座" };

export function englishWordCount(text: string): number {
  return (text.match(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g) ?? []).length;
}

/** Content gate, not a claim of professional exam calibration or official endorsement. */
export function validateExamPack(input: unknown): asserts input is ExamPracticePack {
  const fail = (message: string): never => { throw new Error(`Exam practice content: ${message}`); };
  if (!input || typeof input !== "object") fail("missing pack");
  const pack = input as ExamPracticePack;
  if (!["CET-4", "CET-6"].includes(pack.exam) || !Array.isArray(pack.sets)) fail("invalid pack header");
  const seen = new Set<string>();
  const titles = new Set<string>();
  for (const set of pack.sets) {
    if (!set || typeof set !== "object" || typeof set.id !== "string") fail("invalid set");
    if (!set.id.startsWith(pack.exam === "CET-4" ? "ai-v4-c4-" : "ai-v4-c6-") || seen.has(set.id)) fail(`duplicate or invalid ID ${set.id}`);
    seen.add(set.id);
    if (set.exam !== pack.exam || ![1, 2].includes(set.paper) || !Object.hasOwn(sections, set.sectionKey)) fail(`${set.id}: invalid classification`);
    if (typeof set.title !== "string" || !set.title.trim() || titles.has(set.title)) fail(`${set.id}: duplicate or missing title`);
    titles.add(set.title);
    if (![2, 3].includes(set.difficulty) || !set.directions?.trim() || !Array.isArray(set.rows)) fail(`${set.id}: incomplete instructions`);
    const subjective = ["translation", "writing"].includes(set.sectionKey);
    const expected = subjective ? [1] : ["cloze", "matching"].includes(set.sectionKey) ? [10] : set.sectionKey === "reading" ? [5] : set.subtype === "conversation" ? [4] : set.subtype === "news" ? [2, 3] : [3, 4];
    if (!expected.includes(set.rows.length)) fail(`${set.id}: wrong group size`);
    const source = set.sectionKey === "listening" ? set.transcript : set.context;
    if (!subjective && (!source || source.length < 180)) fail(`${set.id}: missing material`);
    const isC4 = pack.exam === "CET-4";
    const words = englishWordCount(source ?? "");
    const range = set.sectionKey === "listening"
      ? (isC4 ? ({ news: [120, 160], conversation: [220, 260], passage: [200, 240] } as Record<string, number[]>)[set.subtype] : ({ conversation: [280, 320], passage: [240, 260], lecture: [380, 420] } as Record<string, number[]>)[set.subtype])
      : set.sectionKey === "reading" ? (isC4 ? [300, 350] : [400, 450])
      : set.sectionKey === "cloze" ? (isC4 ? [200, 250] : [250, 300])
      : set.sectionKey === "matching" ? (isC4 ? [900, 1050] : [1100, 1250]) : null;
    if (!subjective && (!range || words < range[0] || words > range[1])) fail(`${set.id}: material length ${words}`);
    for (const [index, row] of set.rows.entries()) {
      if (!row || typeof row.stem !== "string" || !row.stem.trim() || typeof row.answer !== "string" || !row.answer.trim() || typeof row.explanation !== "string" || row.explanation.trim().length < 12) fail(`${set.id}/${index}: incomplete row`);
      if (!subjective) {
        const options = row.options ?? set.wordBank ?? [];
        if (!Array.isArray(options) || options.some((option) => typeof option.label !== "string" || !option.label.trim() || typeof option.content !== "string" || !option.content.trim())) fail(`${set.id}/${index}: invalid options`);
        if (new Set(options.map((option) => option.label)).size !== options.length || new Set(options.map((option) => option.content)).size !== options.length) fail(`${set.id}/${index}: repeated option`);
        if (options.filter((option) => option.label === row.answer).length !== 1) fail(`${set.id}/${index}: answer not in options`);
        if (["listening", "reading"].includes(set.sectionKey) && options.map((option) => option.label).join("") !== "ABCD") fail(`${set.id}/${index}: expected A–D choices`);
      }
    }
    if (set.sectionKey === "cloze") {
      if (set.wordBank?.map((option) => option.label).join("") !== "ABCDEFGHIJKLMNO" || new Set(set.rows.map((row) => row.answer)).size !== 10) fail(`${set.id}: expected 15 words and 10 distinct answers`);
      for (let blank = 26; blank <= 35; blank++) {
        if (set.context?.split(`[${blank}]`).length !== 2) fail(`${set.id}: missing or repeated blank ${blank}`);
      }
    }
    if (set.sectionKey === "matching") {
      const labels = [...(set.context ?? "").matchAll(/(?:^|\n)([A-Z])\)/g)].map((match) => match[1]);
      if (labels.join("") !== (isC4 ? "ABCDEFGHIJKLMN" : "ABCDEFGHIJKLMNO")) fail(`${set.id}: invalid matching paragraphs`);
      if (set.rows.some((row) => !labels.includes(row.answer))) fail(`${set.id}: answer points to missing paragraph`);
    }
    if (set.sectionKey === "writing") {
      const modelWords = englishWordCount(set.rows[0].answer);
      if (modelWords < (isC4 ? 120 : 150) || modelWords > (isC4 ? 180 : 200)) fail(`${set.id}: model essay length ${modelWords}`);
    }
  }
  for (const paper of [1, 2]) {
    const sets = pack.sets.filter((set) => set.paper === paper);
    for (const [section, count] of Object.entries({ listening: 25, cloze: 10, matching: 10, reading: 10, translation: 1, writing: 1 })) {
      if (sets.filter((set) => set.sectionKey === section).reduce((sum, set) => sum + set.rows.length, 0) !== count) fail(`${pack.exam}/${paper}: ${section} distribution`);
    }
    const distribution = pack.exam === "CET-4" ? { news: [3, 7], conversation: [2, 8], passage: [3, 10] } : { conversation: [2, 8], passage: [2, 7], lecture: [3, 10] };
    for (const [subtype, [count, questions]] of Object.entries(distribution)) {
      const group = sets.filter((set) => set.sectionKey === "listening" && set.subtype === subtype);
      if (group.length !== count || group.reduce((sum, set) => sum + set.rows.length, 0) !== questions) fail(`${pack.exam}/${paper}: ${subtype} distribution`);
    }
  }
}

validateExamPack(cet4);
validateExamPack(cet6);
export const examPracticeSets: ExamPracticeSet[] = [...cet4.sets, ...cet6.sets];
export const examPracticeSetSizes = new Map(examPracticeSets.map((set) => [set.id, set.rows.length]));
export const examPracticeQuestions: ApprovedAiPracticeQuestion[] = examPracticeSets.flatMap((set) => set.rows.map((row, index) => ({
  id: `${set.id}-${String(index + 1).padStart(2, "0")}`,
  exam: set.exam,
  setTitle: `AI 原创 · ${set.exam === "CET-4" ? "四级" : "六级"}仿真 ${set.paper} · ${set.title.replace(/^(AI 原创|原创仿真)\s*[·・]\s*/, "")}`,
  section: set.sectionKey === "listening" ? listeningLabels[set.subtype] : sections[set.sectionKey],
  sectionKey: set.sectionKey,
  stem: row.stem, answer: row.answer, explanation: row.explanation,
  directions: set.directions, context: set.context, transcript: set.transcript,
  wordBank: set.wordBank, options: row.options ?? set.wordBank ?? [],
  answerMode: ["translation", "writing"].includes(set.sectionKey) ? "self-check" : "choice",
  contentOrigin: "ai-original", reviewStatus: "approved", reviewBatch: EXAM_PRACTICE_BATCH, difficulty: set.difficulty,
})));
