import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { extraQuestions } from "../lib/practice-content.ts";

const root = path.resolve(import.meta.dirname, "..");
const now = Date.now();
const catalog = JSON.parse(await readFile(path.join(root, "public", "data", "materials.json"), "utf8"));
const q = (value) => value == null ? "NULL" : `'${String(value).replaceAll("'", "''")}'`;
const statements = [];

const paperRows = [
  ["paper-c4-2023-06-1", "cet-4-1562", "cet-4-1564", "CET-4", 2023, 6, 1, "2023年6月四级真题·第一套", "真题", 32, "published"],
  ["paper-c6-2023-06-1", "cet-6-374", "cet-6-376", "CET-6", 2023, 6, 1, "2023年6月六级真题·第一套", "真题", 0, "extracting"],
];
statements.push(`INSERT OR IGNORE INTO papers (id,material_id,answer_material_id,exam,year,month,set_number,title,paper_type,question_count,status,created_at) VALUES\n${paperRows.map((row) => `(${row.map(q).join(",")},${now})`).join(",\n")};`);

const sourceBySection = {
  "CET-4": { cloze: "cet-4-1562", matching: "cet-4-1562", reading: "cet-4-1562", translation: "cet-4-1562", writing: "cet-4-1562" },
  "CET-6": { cloze: "cet-6-937", matching: "cet-6-1044", reading: "cet-6-374", translation: "cet-6-374", writing: "cet-6-374" },
};
const sectionLabels = { cloze: "选词填空", matching: "长篇阅读匹配", reading: "仔细阅读", translation: "段落翻译", writing: "写作" };
const sectionOrder = { cloze: 2, matching: 3, reading: 4, translation: 5, writing: 6 };
const setId = (question) => `seed-${question.exam.toLowerCase()}-${question.sectionKey}`;
const grouped = new Map();
for (const question of extraQuestions) {
  const id = setId(question);
  if (!grouped.has(id)) grouped.set(id, []);
  grouped.get(id).push(question);
}

const setRows = [...grouped.entries()].map(([id, questions]) => {
  const first = questions[0];
  const isRealCet4 = first.exam === "CET-4";
  const materialId = sourceBySection[first.exam][first.sectionKey];
  const context = first.context ?? "";
  const wordBank = JSON.stringify(first.wordBank ?? []);
  return [id, materialId, isRealCet4 ? "paper-c4-2023-06-1" : null, first.setTitle, sectionLabels[first.sectionKey], first.sectionKey, first.exam, isRealCet4 ? 2023 : 2023, isRealCet4 ? "真题" : "专项", "按题目要求作答，提交后查看解析。", context, wordBank, null, sectionOrder[first.sectionKey], now];
});
statements.push(`INSERT OR IGNORE INTO question_sets (id,material_id,paper_id,title,section,section_type,exam,year,paper_type,directions,passage_text,word_bank_json,audio_material_id,position,created_at) VALUES\n${setRows.map((row) => `(${row.map(q).join(",")})`).join(",\n")};`);

const typeBySection = { cloze: "blank", matching: "matching", reading: "single", translation: "translation", writing: "writing" };
const positionBySet = new Map();
const questionRows = extraQuestions.map((question) => {
  const id = setId(question);
  const position = (positionBySet.get(id) ?? 0) + 1;
  positionBySet.set(id, position);
  return [question.id, id, typeBySection[question.sectionKey], question.answerMode ?? "choice", question.stem, question.answer, question.explanation, 2, position, 1, question.answerMode === "self-check" ? 15 : 1, now];
});
statements.push(`INSERT OR IGNORE INTO questions (id,set_id,type,answer_mode,stem,answer,explanation,difficulty,position,source_page,max_score,created_at) VALUES\n${questionRows.map((row) => `(${row.map(q).join(",")})`).join(",\n")};`);

const optionRows = extraQuestions.flatMap((question) => question.options.map((option, index) => [question.id, option.label, option.content, index + 1]));
if (optionRows.length) statements.push(`INSERT OR IGNORE INTO question_options (question_id,label,content,position) VALUES\n${optionRows.map((row) => `(${row.map(q).join(",")})`).join(",\n")};`);

const detectRole = (item) => {
  if (item.format === "音频") return "audio";
  if (item.category === "词汇") return "vocabulary";
  if (["答案", "解析", "详解", "译文", "范文"].some((token) => item.title.includes(token))) return "answer";
  if (["真题", "模拟卷", "预测押题", "选词填空", "长篇阅读", "仔细阅读", "阅读", "翻译", "写作", "听力"].includes(item.category)) return "question";
  return "reference";
};
for (let offset = 0; offset < catalog.items.length; offset += 150) {
  const rows = catalog.items.slice(offset, offset + 150).map((item) => [item.id, detectRole(item), "none", "queued", 0, 0, 0, null, null, now]);
  statements.push(`INSERT OR IGNORE INTO ingestion_jobs (material_id,role,extraction_method,status,page_count,extracted_page_count,question_count,artifact_key,error_message,updated_at) VALUES\n${rows.map((row) => `(${row.map(q).join(",")})`).join(",\n")};`);
}

statements.push("UPDATE materials SET question_count = 32 WHERE id = 'cet-4-1562';");
statements.push("PRAGMA optimize;");
await writeFile(path.join(root, "drizzle", "0004_full_practice_seed.sql"), `${statements.join("\n--> statement-breakpoint\n")}\n`, "utf8");

const journalPath = path.join(root, "drizzle", "meta", "_journal.json");
const journal = JSON.parse(await readFile(journalPath, "utf8"));
if (!journal.entries.some((entry) => entry.tag === "0004_full_practice_seed")) {
  journal.entries.push({ idx: 4, version: "6", when: now, tag: "0004_full_practice_seed", breakpoints: true });
  await writeFile(journalPath, `${JSON.stringify(journal, null, 2)}\n`, "utf8");
}
console.log(`Generated full-practice seed: ${extraQuestions.length} questions, ${grouped.size} sets, ${catalog.items.length} ingestion jobs.`);
