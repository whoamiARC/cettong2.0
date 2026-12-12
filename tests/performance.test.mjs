import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { gzipSync } from "node:zlib";
import { packPracticeBank, unpackPracticeBank } from "../lib/practice-snapshot.ts";
import { emptyDailyActivity, studySummary } from "../lib/study-insights.ts";
import { studyStorage } from "../lib/study-storage.ts";

test("published compact snapshot restores every question in order, including choices and answer keys", async () => {
  const folder = new URL("../dist/client/practice-data/", import.meta.url);
  const raw = await readFile(new URL("bank.json", folder));
  const bank = JSON.parse(raw);
  const compact = await readFile(new URL(`snapshots/repeat-v1/${bank.revision}.json`, folder));
  const snapshot = JSON.parse(compact);
  assert.equal(snapshot.revision, bank.revision);
  assert.equal(snapshot.encoding, "repeat-v1");
  assert.ok(gzipSync(compact).length < gzipSync(raw).length);
  const questions = unpackPracticeBank(snapshot);
  assert.equal(questions.length, bank.questions.length);
  questions.forEach((question, i) => assert.deepEqual(question, bank.questions[i], "Question " + i));
  assert.equal(unpackPracticeBank(bank), bank.questions);
});

test("snapshot sharing preserves reordered options and rejects invalid references", () => {
  const rows = [{ options: ["a", "b"] }, { options: ["a", "b"] }, { options: ["b", "a"] }];
  const packed = packPracticeBank(rows, "test");
  assert.equal(packed.questions[1].options, 0);
  assert.deepEqual(unpackPracticeBank(packed), rows);
  assert.throws(() => unpackPracticeBank({ encoding: "repeat-v1", questions: [{ context: 0 }] }), /Missing/);
  assert.throws(() => unpackPracticeBank({ encoding: "future", questions: rows }), /Unknown/);
});

test("summary crosses leap day and excludes self-checked answers from graded accuracy", () => {
  const summary = studySummary({
    "2024-02-23": { ...emptyDailyActivity(), words: 50 },
    "2024-02-24": { ...emptyDailyActivity(), words: 4 },
    "2024-02-29": { ...emptyDailyActivity(), questions: 4, correct: 2, wrong: 1, selfChecked: 1 },
    "2024-03-01": { ...emptyDailyActivity(), materials: 1 },
  }, 7, "2024-03-01");
  assert.equal(summary.keys[0], "2024-02-24");
  assert.equal(summary.activeDays, 3);
  assert.equal(summary.total.words, 4);
  assert.equal(summary.judged, 3);
  assert.equal(summary.accuracy, 67);
  assert.equal(summary.trend.at(-2).value, 4);
});

test("study writes skip duplicates but handle external changes and full storage", (t) => {
  let writes = 0;
  let current = null;
  let full = false;
  const original = globalThis.window;
  t.after(() => { if (original === undefined) delete globalThis.window; else globalThis.window = original; });
  globalThis.window = { localStorage: {
    getItem: () => current,
    setItem: (_key, value) => {
      if (full) throw new Error("quota");
      writes++;
      current = value;
    },
  } };
  studyStorage.setItem("progress", "a");
  studyStorage.setItem("progress", "a");
  assert.equal(writes, 1);
  current = "b";
  studyStorage.setItem("progress", "a");
  assert.equal(writes, 2);
  full = true;
  studyStorage.setItem("progress", "c");
  assert.equal(studyStorage.getItem("progress"), "c");
  full = false;
  studyStorage.setItem("progress", "c");
  assert.equal(current, "c");
  assert.equal(writes, 3);
});
