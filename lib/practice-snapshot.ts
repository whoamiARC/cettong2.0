import type { PracticeQuestion } from "./practice-content.ts";

// Only these string/array fields can be shared. Zero means “same as the
// previous question”. Ordered options must match exactly, including labels.
const sharedFields = ["context", "transcript", "directions", "options", "wordBank"] as const;
type Field = typeof sharedFields[number];
type PackedQuestion = Omit<PracticeQuestion, Field> & Partial<Record<Field, string | PracticeQuestion["options"] | 0>>;
export type PracticeSnapshot = { revision: string; encoding: "repeat-v1"; questions: PackedQuestion[] };
export type BankPayload = PracticeSnapshot | { revision: string; encoding?: undefined; questions?: PracticeQuestion[] };

export function packPracticeBank(questions: PracticeQuestion[], revision: string): PracticeSnapshot {
  const rows = questions.map((question, i) => {
    const row: PackedQuestion = { ...question };
    const previous = questions[i - 1];
    if (previous) for (const field of sharedFields) {
      const value = question[field];
      if (value !== undefined && (value === previous[field] ||
          (Array.isArray(value) && JSON.stringify(value) === JSON.stringify(previous[field])))) {
        row[field] = 0;
      }
    }
    return row;
  });
  return { revision, encoding: "repeat-v1", questions: rows };
}

// Expand the freshly parsed response once, retaining shared read-only lists.
// Development and older clients keep using the ordinary JSON bank.
export function unpackPracticeBank(data: BankPayload): PracticeQuestion[] {
  if (!Array.isArray(data.questions) || !data.questions.length) throw new Error("Empty practice bank");
  if (data.encoding === undefined) return data.questions;
  if (data.encoding !== "repeat-v1") throw new Error("Unknown practice format");
  let previous: PackedQuestion | undefined;
  for (const row of data.questions) {
    for (const field of sharedFields) {
      if (row[field] !== 0) continue;
      const value = previous?.[field];
      if (value === undefined || value === 0) throw new Error("Missing shared question field");
      row[field] = value;
    }
    previous = row;
  }
  return data.questions as PracticeQuestion[];
}
