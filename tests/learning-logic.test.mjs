import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { sql } from "drizzle-orm";
import { SQLiteSyncDialect } from "drizzle-orm/sqlite-core";
import { gradeAnswer, reviewTime, dueReviews, wordExam, studyRange } from "../lib/learning-state.ts";
import { gradingCounts } from "../lib/learning-grading.ts";
import { questions, questionSets, userAnswers } from "../db/schema.ts";
import { hashPassword, verifyPassword } from "../lib/password.ts";

test("objective answers are graded and subjective answers remain ungraded", () => {
  assert.equal(gradeAnswer("choice", " a ", "A"), true);
  assert.equal(gradeAnswer(undefined, "B", " b "), true);
  assert.equal(gradeAnswer("choice", "B", "A"), false);
  for (const mode of ["self-check", "text"]) {
    assert.equal(gradeAnswer(mode, "same", "same"), null);
    assert.equal(gradeAnswer(mode, "different", "same"), null);
  }
});

test("due reviews respect boundaries and preserve the original array", () => {
  const now = Date.parse("2026-09-07T00:00:00+08:00");
  const items = [
    { id: "future", nextReviewAt: now + 1 },
    { id: "exact", nextReviewAt: new Date(now) },
    { id: "past", nextReviewAt: new Date(now - 1000).toISOString() },
    { id: "legacy" }, { id: "invalid", nextReviewAt: "bad date" },
  ];
  const before = structuredClone(items);
  assert.equal(reviewTime(), 0);
  assert.equal(reviewTime("bad date"), 0);
  assert.equal(reviewTime(new Date(now).toISOString()), now);
  assert.deepEqual(dueReviews(items, now).map((item) => item.id), ["legacy", "invalid", "past", "exact"]);
  assert.deepEqual(items, before);
});

test("saved word IDs identify their vocabulary bank", () => {
  for (const [id, expected] of [
    ["cet-4-example", "CET-4"], ["cet-6-example", "CET-6"],
    ["selected-word:CET-4:example", "CET-4"], ["selected-word:CET-6:example", "CET-6"], ["unknown", null],
  ]) assert.equal(wordExam(id), expected);
});

test("study range contains 365 complete China days", () => {
  const { start, end, startKey } = studyRange("2026-09-07");
  assert.equal(startKey, "2025-09-08");
  assert.equal(start.getTime(), Date.parse("2025-09-08T00:00:00+08:00"));
  assert.equal(end.getTime(), Date.parse("2026-09-08T00:00:00+08:00"));
  assert.equal(end.getTime() - start.getTime(), 365 * 86400000);
});

test("shared SQL excludes old subjective flags without rewriting history", (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(`
    CREATE TABLE question_sets(id TEXT PRIMARY KEY, section_type TEXT);
    CREATE TABLE questions(id TEXT PRIMARY KEY, set_id TEXT, answer_mode TEXT);
    CREATE TABLE user_answers(id INTEGER PRIMARY KEY, user_id TEXT, question_id TEXT, is_correct INTEGER NOT NULL, answered_at INTEGER);
    INSERT INTO question_sets VALUES ('r','reading'),('w','writing'),('t','translation');
    INSERT INTO questions VALUES ('choice','r','choice'),('self','w','self-check'),('text','t','text');
  `);
  const { start, end } = studyRange("2026-09-07");
  const startMs = start.getTime(), endMs = end.getTime();
  const midnight = Date.parse("2026-09-07T00:00:00+08:00");
  const insert = db.prepare("INSERT INTO user_answers(user_id,question_id,is_correct,answered_at) VALUES (?,?,?,?)");
  for (const row of [
    ["alice", "choice", 1, startMs - 1], ["alice", "choice", 1, startMs],
    ["alice", "choice", 1, midnight - 1], ["alice", "choice", 0, midnight],
    ["alice", "choice", 1, midnight + 1], ["alice", "self", 1, midnight + 2],
    ["alice", "self", 0, midnight + 3], ["alice", "text", 1, midnight + 4],
    ["bob", "choice", 1, midnight], ["alice", "choice", 1, endMs - 1], ["alice", "choice", 1, endMs],
  ]) insert.run(...row);
  const snapshot = () => db.prepare("SELECT * FROM user_answers ORDER BY id").all();
  const before = snapshot();
  db.exec("PRAGMA query_only = ON");
  const day = sql`date(${userAnswers.answeredAt} / 1000, 'unixepoch', '+8 hours')`;
  const counts = gradingCounts(sql`${questions.answerMode}`, sql`${userAnswers.isCorrect}`);
  const query = new SQLiteSyncDialect().sqlToQuery(sql`
    SELECT ${day} AS date, ${questionSets.sectionType} AS section,
      ${counts.correct} AS correct, ${counts.wrong} AS wrong, ${counts.selfChecked} AS selfChecked
    FROM ${userAnswers}
    JOIN ${questions} ON ${userAnswers.questionId} = ${questions.id}
    JOIN ${questionSets} ON ${questions.setId} = ${questionSets.id}
    WHERE ${userAnswers.userId} = ${"alice"}
      AND ${userAnswers.answeredAt} >= ${startMs} AND ${userAnswers.answeredAt} < ${endMs}
    GROUP BY ${day}, ${questionSets.sectionType} ORDER BY ${day}, ${questionSets.sectionType}
  `);
  const rows = db.prepare(query.sql).all(...query.params).map((row) => ({ ...row }));
  assert.deepEqual(rows, [
    { date:"2025-09-08", section:"reading", correct:1, wrong:0, selfChecked:0 },
    { date:"2026-09-06", section:"reading", correct:1, wrong:0, selfChecked:0 },
    { date:"2026-09-07", section:"reading", correct:2, wrong:1, selfChecked:0 },
    { date:"2026-09-07", section:"translation", correct:0, wrong:0, selfChecked:1 },
    { date:"2026-09-07", section:"writing", correct:0, wrong:0, selfChecked:2 },
  ]);
  assert.deepEqual(snapshot(), before);
});

test("typed password salt retains the existing password format", async () => {
  const hash = await hashPassword("test-only-password-123");
  assert.match(hash, /^pbkdf2-sha256\$100000\$/);
  assert.equal(await verifyPassword("test-only-password-123", hash), true);
  assert.equal(await verifyPassword("wrong-password", hash), false);
});
