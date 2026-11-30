export function gradeAnswer(mode: string | undefined, answer: string, expected: string): boolean | null {
  return mode && mode !== "choice" ? null : answer.trim().toUpperCase() === expected.trim().toUpperCase();
}

export function reviewTime(value?: string | Date | number): number {
  if (value == null) return 0;
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : 0;
}

export function dueReviews<T extends { nextReviewAt?: string | Date | number }>(items: T[], now: number): T[] {
  return items.filter((item) => reviewTime(item.nextReviewAt) <= now)
    .sort((a, b) => reviewTime(a.nextReviewAt) - reviewTime(b.nextReviewAt));
}

export function wordExam(id: string): "CET-4" | "CET-6" | null {
  if (/^(cet-6-|selected-word:CET-6:)/.test(id)) return "CET-6";
  if (/^(cet-4-|selected-word:CET-4:)/.test(id)) return "CET-4";
  return null;
}

export function studyRange(today: string) {
  const end = new Date(`${today}T00:00:00+08:00`).getTime() + 86_400_000;
  const start = new Date(end - 365 * 86_400_000);
  return { start, end: new Date(end), startKey: start.toLocaleDateString("en-CA", { timeZone:"Asia/Shanghai" }) };
}
