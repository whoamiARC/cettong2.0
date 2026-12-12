import { practiceSections, type PracticeSection } from "./practice-content.ts";

export type ActivityMap = Record<string, number>;
export type DailyActivity = {
  questions: number;
  correct: number;
  wrong: number;
  selfChecked?: number;
  words: number;
  known: number;
  again: number;
  materials: number;
  durationSeconds: number;
  sections: Partial<Record<PracticeSection, number>>;
};
export type ActivityDetailsMap = Record<string, DailyActivity>;

export function emptyDailyActivity(): DailyActivity {
  return { questions: 0, correct: 0, wrong: 0, words: 0, known: 0, again: 0, materials: 0, durationSeconds: 0, sections: {} };
}

export function previousDateKey(today: string, daysAgo: number) {
  const date = new Date(`${today}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - daysAgo);
  return date.toISOString().slice(0, 10);
}

export function studySummary(activityDetails: ActivityDetailsMap, summaryRange: 7 | 30, today: string) {
  const keys = Array.from({ length: summaryRange }, (_, index) => previousDateKey(today, summaryRange - 1 - index));
  const total = emptyDailyActivity();
  let activeDays = 0;
  for (const key of keys) {
    const detail = activityDetails[key];
    if (!detail) continue;
    if (detail.questions + detail.words + detail.materials > 0) activeDays += 1;
    total.questions += detail.questions;
    total.correct += detail.correct;
    total.wrong += detail.wrong;
    total.words += detail.words;
    total.known += detail.known;
    total.again += detail.again;
    total.materials += detail.materials;
    total.durationSeconds += detail.durationSeconds;
    for (const section of practiceSections) total.sections[section.key] = (total.sections[section.key] ?? 0) + (detail.sections[section.key] ?? 0);
  }
  const judged = total.correct + total.wrong;
  const accuracy = judged ? Math.round(total.correct / judged * 100) : 0;
  const sectionValues = practiceSections.map((section) => ({ ...section, value: total.sections[section.key] ?? 0 }));
  const maxSection = Math.max(1, ...sectionValues.map((section) => section.value));
  const weakest = sectionValues.reduce((a, b) => b.value < a.value ? b : a);
  const strongest = sectionValues.reduce((a, b) => b.value > a.value ? b : a);
  const trend = keys.map((key) => ({ key, value: (activityDetails[key]?.questions ?? 0) + (activityDetails[key]?.words ?? 0) }));
  const maxTrend = Math.max(1, ...trend.map((item) => item.value));
  return { keys, total, activeDays, accuracy, judged, sectionValues, maxSection, weakest, strongest, trend, maxTrend };
}
