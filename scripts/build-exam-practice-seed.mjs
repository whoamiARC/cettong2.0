import { mkdir, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { examPracticeQuestions, examPracticeSets } from "../lib/exam-practice.ts";

const quote = (value) => value == null ? "NULL" : `'${String(value).replaceAll("'", "''")}'`;
const typeBySection = { listening: "single", cloze: "blank", matching: "matching", reading: "single", translation: "translation", writing: "writing" };
const createdAt = Date.parse("2026-09-07T00:00:00Z");

/** Append-only and deterministic. Deliberately separate from schema migrations. */
export function buildExamPracticeSeed() {
  const statements = ["-- AI-original exam-structure practice. No schema changes; no deletion or replacement of existing questions."];
  for (const [setIndex, set] of examPracticeSets.entries()) {
    const rows = examPracticeQuestions.filter((question) => question.id.startsWith(`${set.id}-`));
    const first = rows[0];
    if (rows.length !== set.rows.length) throw new Error(`Frontend/seed mismatch: ${set.id}`);
    const setValues = [set.id, first.setTitle, first.section, set.sectionKey, first.directions, first.context ?? first.transcript ?? "", JSON.stringify(first.wordBank ?? []), 10000 + setIndex, first.exam, "模拟", createdAt];
    statements.push(`INSERT OR IGNORE INTO question_sets (id,title,section,section_type,directions,passage_text,word_bank_json,position,exam,paper_type,created_at) VALUES (${setValues.map(quote).join(",")});`);
    for (const [position, question] of rows.entries()) {
      const values = [question.id, set.id, typeBySection[question.sectionKey], question.answerMode, question.stem, question.answer, question.explanation, question.difficulty, question.answerMode === "self-check" ? 15 : 1, position + 1, createdAt];
      statements.push(`INSERT OR IGNORE INTO questions (id,set_id,type,answer_mode,stem,answer,explanation,difficulty,max_score,position,created_at) VALUES (${values.map(quote).join(",")});`);
      for (const [index, option] of question.options.entries()) {
        statements.push(`INSERT OR IGNORE INTO question_options (question_id,label,content,position) VALUES (${[question.id, option.label, option.content, index + 1].map(quote).join(",")});`);
      }
    }
  }
  return `${statements.join("\n")}\n`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const directory = new URL("../seed/", import.meta.url);
  await mkdir(directory, { recursive: true });
  await writeFile(new URL("ai-exam-practice-v4.sql", directory), buildExamPracticeSeed(), "utf8");
  console.log(`Generated append-only seed: ${examPracticeQuestions.length} questions / ${examPracticeSets.length} material groups. No database was modified.`);
}
