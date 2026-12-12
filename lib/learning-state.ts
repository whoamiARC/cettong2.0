import { chinaDateKey } from "./date.ts";

export function gradeAnswer(mode: string | undefined, answer: string, expected: string): boolean | null {
  return mode && mode !== "choice" ? null : answer.trim().toUpperCase() === expected.trim().toUpperCase();
}

export function reviewTime(value?: string | Date | number): number {
  if (value == null) return 0;
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : 0;
}

export function dueReviews<T extends { nextReviewAt?: string | Date | number }>(items: T[], now: number): T[] {
  // Parse each timestamp once, including legacy ISO strings and missing dates.
  const due: { item: T; time: number }[] = [];
  for (const item of items) {
    const time = reviewTime(item.nextReviewAt);
    if (time <= now) due.push({ item, time });
  }
  return due.sort((a, b) => a.time - b.time).map(({ item }) => item);
}

export function wordExam(id: string): "CET-4" | "CET-6" | null {
  if (/^(cet-6-|selected-word:CET-6:)/.test(id)) return "CET-6";
  if (/^(cet-4-|selected-word:CET-4:)/.test(id)) return "CET-4";
  return null;
}

export function studyRange(today: string) {
  const end = new Date(`${today}T00:00:00+08:00`).getTime() + 86_400_000;
  const start = new Date(end - 365 * 86_400_000);
  return { start, end: new Date(end), startKey: chinaDateKey(start) };
}
