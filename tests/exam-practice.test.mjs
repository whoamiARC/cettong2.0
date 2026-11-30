import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import cet4 from "../lib/content/cet4-exam-pack.json" with { type: "json" };
import cet6 from "../lib/content/cet6-exam-pack.json" with { type: "json" };
import { examPracticeQuestions, examPracticeSets, validateExamPack } from "../lib/exam-practice.ts";
import { approvedAiQuestions, auditApprovedAiBank, findApprovedAiQuestion } from "../lib/approved-ai-practice.ts";
import { followingPracticeSetIndex, preferredPracticeSetIndex } from "../lib/practice-navigation.ts";
import { normalizeListeningTranscript } from "../lib/english-speech.ts";
import { buildExamPracticeSeed } from "../scripts/build-exam-practice-seed.mjs";
import { expandedAiQuestions } from "../lib/approved-ai-practice-expanded.ts";
import { volume3AiQuestions } from "../lib/approved-ai-practice-volume3.ts";

test("cloze rejects any bank word after a blank, including distractors, punctuation and case", () => {
  const original = approvedAiQuestions.find((question) => question.sectionKey === "cloze");
  for (const option of original.options) {
    const broken = approvedAiQuestions.map((question) => question.id === original.id ? {
      ...question, context: question.context.replace(/\[1\]/, `[1] (${option.content.toUpperCase()})`),
    } : question);
    assert.throws(() => auditApprovedAiBank(broken), /option immediately after blank/);
  }
  for (const exam of ["CET-4", "CET-6"]) {
    const cloze = approvedAiQuestions.filter((question) => question.exam === exam && question.sectionKey === "cloze");
    const title = [...new Set(cloze.map((question) => question.setTitle))][12];
    const set = cloze.filter((question) => question.setTitle === title);
    const words = new Set(set[0].options.map((option) => option.content.toLowerCase()));
    for (const match of set[0].context.matchAll(/\[(\d+)\][\s\p{P}]*([a-z]+)/giu)) assert.equal(words.has(match[2].toLowerCase()), false, `${exam} set 13 blank ${match[1]}`);
  }
});

test("all matching sets have varied answers and keep original stem-answer-explanation tuples", () => {
  const groups = new Map();
  for (const question of approvedAiQuestions.filter((item) => item.sectionKey === "matching")) {
    const key = `${question.exam}:${question.setTitle}`;
    groups.set(key, [...(groups.get(key) ?? []), question]);
  }
  const sequences = new Set();
  const removeQuestionNumber = (stem) => stem.replace(/^\d+\.\s*/, "");
  for (const [key, set] of groups) {
    const answers = set.map((question) => question.answer);
    const sequenceKey = `${set[0].exam}:${answers.join("")}`;
    assert.equal(sequences.has(sequenceKey), false, key);
    sequences.add(sequenceKey);
    assert.equal(answers.some((answer, index) => index && answer.charCodeAt(0) === answers[index - 1].charCodeAt(0) + 1), false, key);
    if (set[0].id.startsWith("ai-v4-")) assert.deepEqual(set.map((question) => Number(question.stem.match(/^\d+/)?.[0])), Array.from({ length: set.length }, (_, index) => 36 + index));
  }
  for (const original of [...expandedAiQuestions, ...volume3AiQuestions, ...examPracticeQuestions].filter((question) => question.sectionKey === "matching")) {
    const set = groups.get(`${original.exam}:${original.setTitle}`);
    assert.ok(set.some((question) => removeQuestionNumber(question.stem) === removeQuestionNumber(original.stem) && question.answer === original.answer && question.explanation === original.explanation && question.context === original.context), original.id);
  }
});

test("four complete original papers follow their own exam structure and material lengths", () => {
  for (const pack of [cet4, cet6]) assert.doesNotThrow(() => validateExamPack(pack));
  assert.equal(examPracticeQuestions.length, 228);
  assert.equal(examPracticeSets.length, 54);
  for (const set of examPracticeSets.filter((item) => item.sectionKey === "translation")) {
    const chinese = ((set.context ?? set.rows[0].stem).match(/\p{Script=Han}/gu) ?? []).length;
    // Exclude the instruction prefix when a producer includes one in the stem.
    const material = set.context ?? set.rows[0].stem.replace(/^.*?[：:]\s*/, "");
    const count = (material.match(/\p{Script=Han}/gu) ?? []).length;
    assert.ok(count >= (set.exam === "CET-4" ? 140 : 180) && count <= (set.exam === "CET-4" ? 160 : 200), `${set.id}: ${count}/${chinese} Han characters`);
    assert.ok(set.rows[0].answer.length > 100, `${set.id}: complete model translation`);
  }
});

test("daily cloze set ten aligns questions two and five with the visible word bank", () => {
  for (const [exam, expected] of [["CET-4", ["checked", "update"]], ["CET-6", ["monitored", "adapt"]]]) {
    const cloze = approvedAiQuestions.filter((question) => question.exam === exam && question.sectionKey === "cloze");
    const title = [...new Set(cloze.map((question) => question.setTitle))][9];
    const set = cloze.filter((question) => question.setTitle === title);
    for (const [index, word] of [[1, expected[0]], [4, expected[1]]]) {
      const question = set[index];
      assert.equal(findApprovedAiQuestion(question.id), question);
      assert.ok(question.stem.includes(`[${index + 1}]`));
      assert.ok(question.context.includes(`[${index + 1}]`));
      assert.doesNotMatch(question.context, new RegExp(`\\b${word}\\b`, "i"));
      assert.equal(question.wordBank.find((option) => option.label === question.answer)?.content, word);
    }
  }
});

test("content gate rejects missing questions, reused cloze keys, wrong choices and missing paragraphs", () => {
  for (const alter of [
    (pack) => pack.sets[0].rows.pop(),
    (pack) => { const rows = pack.sets.find((set) => set.sectionKey === "cloze").rows; rows[1].answer = rows[0].answer; },
    (pack) => { pack.sets[0].rows[0].answer = "Z"; },
    (pack) => { const set = pack.sets.find((item) => item.sectionKey === "matching"); set.context = set.context.replace("N)", "M)"); },
    (pack) => { pack.sets[0].transcript = "Too short."; },
  ]) {
    const broken = structuredClone(cet4); alter(broken);
    assert.throws(() => validateExamPack(broken), /Exam practice content/);
  }
});

test("new bank appends to all legacy IDs without shifting saved set cursors", () => {
  assert.equal(approvedAiQuestions.length, 1188);
  assert.equal(approvedAiQuestions.slice(0, 960).some((question) => question.id.startsWith("ai-v4-")), false);
  assert.deepEqual(approvedAiQuestions.slice(960).map((question) => question.id), examPracticeQuestions.map((question) => question.id));
  assert.equal(auditApprovedAiBank(approvedAiQuestions).setCount, 374);
  const groups = [{ questions: [{ id: "ai-old-1" }] }, { questions: [{ id: "ai-v4-new-1" }] }, { questions: [{ id: "ai-v4-new-2" }] }];
  assert.equal(preferredPracticeSetIndex(groups, new Set()), 1);
  assert.equal(preferredPracticeSetIndex(groups, new Set(["ai-v4-new-1"])), 2);
  assert.equal(preferredPracticeSetIndex(groups, new Set(["ai-v4-new-1", "ai-v4-new-2"])), 0);
  assert.equal(preferredPracticeSetIndex([], new Set()), -1);
  assert.equal(groups[0].questions[0].id, "ai-old-1");
  assert.equal(followingPracticeSetIndex(groups, 2, new Set(["ai-v4-new-1", "ai-v4-new-2"])), 0);
  assert.equal(followingPracticeSetIndex(groups, 0, new Set(["ai-old-1"])), 1);
  assert.equal(followingPracticeSetIndex(groups, 2, new Set(["ai-old-1", "ai-v4-new-1", "ai-v4-new-2"])), -1);
  assert.equal(followingPracticeSetIndex([], 0, new Set()), -1);
  assert.equal(followingPracticeSetIndex([groups[0]], 0, new Set()), -1);
});

test("listening preparation removes both short and full speaker labels without dropping dialogue", () => {
  assert.equal(normalizeListeningTranscript("W: Meet at 2:30.\nM: Yes.\nWoman: Bring 3 books.\nMan: All right."), "Meet at two thirty. Yes. Bring three books. All right.");
  for (const set of examPracticeSets.filter((item) => item.subtype === "conversation")) {
    const spoken = normalizeListeningTranscript(set.transcript);
    assert.doesNotMatch(spoken, /\b(?:Woman|Man|W|M):/);
    assert.ok(spoken.length > 900, set.id);
  }
});

test("append-only seed is deterministic, rerunnable and preserves existing answer history", () => {
  const sql = buildExamPracticeSeed();
  assert.equal(sql, buildExamPracticeSeed());
  assert.doesNotMatch(sql, /^(?:DELETE|DROP|UPDATE|ALTER|INSERT OR REPLACE)\b/im);
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(`PRAGMA foreign_keys=ON;
      CREATE TABLE question_sets (id TEXT PRIMARY KEY,title TEXT,section TEXT,section_type TEXT,directions TEXT,passage_text TEXT,word_bank_json TEXT,position INTEGER,exam TEXT,paper_type TEXT,created_at INTEGER);
      CREATE TABLE questions (id TEXT PRIMARY KEY,set_id TEXT REFERENCES question_sets(id) ON DELETE CASCADE,type TEXT,answer_mode TEXT,stem TEXT,answer TEXT,explanation TEXT,difficulty INTEGER,max_score INTEGER,position INTEGER,created_at INTEGER,UNIQUE(set_id,position));
      CREATE TABLE question_options (question_id TEXT REFERENCES questions(id) ON DELETE CASCADE,label TEXT,content TEXT,position INTEGER,UNIQUE(question_id,label));
      CREATE TABLE user_answers (question_id TEXT REFERENCES questions(id) ON DELETE CASCADE,answer TEXT);
      INSERT INTO question_sets(id,title) VALUES('legacy','Keep this');
      INSERT INTO questions(id,set_id,answer) VALUES('legacy-question','legacy','B');
      INSERT INTO user_answers VALUES('legacy-question','A');`);
    db.exec(sql); db.exec(sql);
    assert.equal(db.prepare("SELECT count(*) AS n FROM questions").get().n, 229);
    assert.equal(db.prepare("SELECT count(*) AS n FROM question_sets").get().n, 55);
    assert.equal(db.prepare("SELECT count(*) AS n FROM question_options").get().n, examPracticeQuestions.reduce((sum, question) => sum + question.options.length, 0));
    assert.equal(db.prepare("SELECT answer FROM user_answers").get().answer, "A");
    const select = db.prepare("SELECT q.answer,q.answer_mode,s.title,s.passage_text FROM questions q JOIN question_sets s ON s.id=q.set_id WHERE q.id=?");
    for (const question of examPracticeQuestions) {
      const row = select.get(question.id);
      assert.equal(row.answer, question.answer); assert.equal(row.answer_mode, question.answerMode);
      assert.equal(row.title, question.setTitle); assert.equal(row.passage_text, question.context ?? question.transcript ?? "");
    }
  } finally { db.close(); }
});
