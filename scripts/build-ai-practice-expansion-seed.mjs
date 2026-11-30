import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { approvedAiQuestions } from "../lib/approved-ai-practice.ts";

const root = path.resolve(import.meta.dirname, "..");
const createdAt = Date.now();
const reviewBatch = "ai-original-2026-08-v2";
const seedQuestions = approvedAiQuestions.filter((question) => question.reviewBatch === reviewBatch);
const quote = (value) => value == null ? "NULL" : `'${String(value).replaceAll("'", "''")}'`;
const sectionLabels = {
  listening: "听力理解",
  cloze: "选词填空",
  matching: "长篇阅读匹配",
  reading: "仔细阅读",
  translation: "段落翻译",
  writing: "写作",
};
const sectionOrder = { listening: 1, cloze: 2, matching: 3, reading: 4, translation: 5, writing: 6 };
const typeBySection = { listening: "single", cloze: "blank", matching: "matching", reading: "single", translation: "translation", writing: "writing" };

if (seedQuestions.length !== 392) {
  throw new Error(`Expected 392 expansion questions, received ${seedQuestions.length}.`);
}

const grouped = new Map();
for (const question of seedQuestions) {
  const key = `${question.exam}:${question.sectionKey}:${question.setTitle}`;
  const questions = grouped.get(key) ?? [];
  questions.push(question);
  grouped.set(key, questions);
}

const setRows = [];
const questionRows = [];
const optionRows = [];
const setPosition = new Map();
for (const questions of grouped.values()) {
  const first = questions[0];
  const setId = questions.length > 1 ? first.id.replace(/-\d+$/, "") : `${first.id}-set`;
  const positionKey = `${first.exam}:${first.sectionKey}`;
  const position = (setPosition.get(positionKey) ?? 0) + 1;
  setPosition.set(positionKey, position);
  setRows.push([
    setId,
    null,
    null,
    first.setTitle,
    sectionLabels[first.sectionKey],
    first.sectionKey,
    first.directions ?? "按题目要求作答，提交后查看解析。",
    first.context ?? first.transcript ?? "",
    JSON.stringify(first.wordBank ?? []),
    null,
    sectionOrder[first.sectionKey] * 10 + position,
    first.exam,
    null,
    "专项",
    createdAt,
  ]);
  questions.forEach((question, index) => {
    questionRows.push([
      question.id,
      setId,
      typeBySection[question.sectionKey],
      question.answerMode ?? "choice",
      question.stem,
      question.answer,
      question.explanation,
      question.difficulty,
      question.answerMode === "self-check" ? 15 : 1,
      index + 1,
      null,
      createdAt,
    ]);
    question.options.forEach((option, optionIndex) => optionRows.push([question.id, option.label, option.content, optionIndex + 1]));
  });
}

function buildInsertStatements(prefix, rows, chunkSize) {
  const statements = [];
  for (let index = 0; index < rows.length; index += chunkSize) {
    const chunk = rows.slice(index, index + chunkSize);
    statements.push(`${prefix} VALUES\n${chunk.map((row) => `(${row.map(quote).join(",")})`).join(",\n")};`);
  }
  return statements;
}

const statements = [
  ...buildInsertStatements("INSERT OR IGNORE INTO question_sets (id,material_id,paper_id,title,section,section_type,directions,passage_text,word_bank_json,audio_material_id,position,exam,year,paper_type,created_at)", setRows, 32),
  ...buildInsertStatements("INSERT OR IGNORE INTO questions (id,set_id,type,answer_mode,stem,answer,explanation,difficulty,max_score,position,source_page,created_at)", questionRows, 48),
  ...buildInsertStatements("INSERT OR IGNORE INTO question_options (question_id,label,content,position)", optionRows, 80),
  "PRAGMA optimize;",
];

await writeFile(path.join(root, "drizzle", "0012_ai_practice_expansion.sql"), `${statements.join("\n--> statement-breakpoint\n")}\n`, "utf8");

const journalPath = path.join(root, "drizzle", "meta", "_journal.json");
const journal = JSON.parse(await readFile(journalPath, "utf8"));
if (!journal.entries.some((entry) => entry.tag === "0012_ai_practice_expansion")) {
  journal.entries.push({ idx: 12, version: "6", when: createdAt, tag: "0012_ai_practice_expansion", breakpoints: true });
  await writeFile(journalPath, `${JSON.stringify(journal, null, 2)}\n`, "utf8");
}

console.log(`Generated AI practice expansion: ${seedQuestions.length} questions across ${grouped.size} sets.`);
