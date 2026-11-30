// 生成把线上数据库（D1）里的选词填空同步为当前题库内容的 SQL。
// 用法：node --experimental-strip-types scripts/build-cloze-sync-sql.mjs
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { approvedAiQuestions } from "../lib/approved-ai-practice.ts";

const quote = (value) => `'${String(value).replaceAll("'", "''")}'`;
const sets = new Map();
for (const q of approvedAiQuestions) {
  if (q.sectionKey !== "cloze") continue;
  const key = `${q.exam}|${q.setTitle}`;
  sets.set(key, [...(sets.get(key) ?? []), q]);
}
const statements = [];
for (const questions of sets.values()) {
  const first = questions[0];
  statements.push(`UPDATE question_sets SET passage_text=${quote(first.context ?? "")}, word_bank_json=${quote(JSON.stringify(first.wordBank ?? first.options))} WHERE id=(SELECT set_id FROM questions WHERE id=${quote(first.id)});`);
  for (const q of questions) {
    statements.push(`UPDATE questions SET answer=${quote(q.answer)}, explanation=${quote(q.explanation)} WHERE id=${quote(q.id)};`);
    for (const option of q.options) statements.push(`UPDATE question_options SET content=${quote(option.content)} WHERE question_id=${quote(q.id)} AND label=${quote(option.label)};`);
  }
}
const file = path.resolve(import.meta.dirname, "..", "scripts", "cloze-sync.sql");
await writeFile(file, `${statements.join("\n")}\n`, "utf8");
console.log(`wrote ${statements.length} statements for ${sets.size} sets -> ${file}`);
