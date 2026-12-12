export type HistoryExam = "CET-4" | "CET-6";
export type StudiedWord = {
  wordId: string;
  word: string;
  phonetic: string;
  meaning: string;
  exam: HistoryExam;
  mastery: number;
  reviewCount: number;
  lastReviewedAt: string | number | null;
};
export const WORD_HISTORY_PAGE_SIZE = 40;

export function historyOptions(params: URLSearchParams): { page: number; exam: HistoryExam | null; query: string } {
  const rawPage = Number(params.get("page") ?? 1);
  const exam = params.get("exam");
  return {
    page: Number.isSafeInteger(rawPage) && rawPage > 0 ? Math.min(rawPage, 10000) : 1,
    exam: exam === "CET-4" || exam === "CET-6" ? exam : null,
    query: (params.get("q") ?? "").trim().slice(0, 80),
  };
}

// Only actual word identities are imported. Daily totals/cursors cannot reconstruct history.
export function readLocalWordHistory(raw: string | null, legacyRaw: string | null = null): StudiedWord[] {
  const byId = new Map<string, StudiedWord>();
  for (const source of [legacyRaw, raw]) {
    let rows: unknown;
    try { rows = JSON.parse(source ?? "[]"); } catch { continue; }
    if (!Array.isArray(rows)) continue;
    for (const row of rows) {
      if (!row || typeof row !== "object" || typeof row.wordId !== "string" || !row.wordId || typeof row.word !== "string" || typeof row.meaning !== "string" || !["CET-4", "CET-6"].includes(row.exam)) continue;
      byId.set(row.wordId, {
        wordId: row.wordId, word: row.word, phonetic: typeof row.phonetic === "string" ? row.phonetic : "", meaning: row.meaning, exam: row.exam,
        mastery: Math.max(0, Math.min(100, Number(row.mastery) || 0)),
        reviewCount: Math.max(1, Math.floor(Number(row.reviewCount) || 1)),
        lastReviewedAt: typeof row.lastReviewedAt === "number" || typeof row.lastReviewedAt === "string" ? row.lastReviewedAt : null,
      });
    }
  }
  return [...byId.values()];
}

export function recordStudiedWord(history: StudiedWord[], word: { id: string; word: string; phonetic: string; meaning: string; exam?: HistoryExam }, exam: HistoryExam, result: "again" | "known", now: number): StudiedWord[] {
  const previous = history.find((item) => item.wordId === word.id);
  const saved: StudiedWord = {
    wordId: word.id, word: word.word, phonetic: word.phonetic, meaning: word.meaning, exam: word.exam ?? exam,
    mastery: Math.max(0, Math.min(100, (previous?.mastery ?? 0) + (result === "known" ? 25 : -10))),
    reviewCount: (previous?.reviewCount ?? 0) + 1, lastReviewedAt: now,
  };
  return [...history.filter((item) => item.wordId !== word.id), saved];
}

const compareWords = new Intl.Collator("en").compare;

export function filterHistory(history: StudiedWord[], options: ReturnType<typeof historyOptions>) {
  const query = options.query.toLocaleLowerCase();
  return history.filter((item) => (!options.exam || item.exam === options.exam) && (!query || item.word.toLocaleLowerCase().includes(query) || item.meaning.toLocaleLowerCase().includes(query)))
    .sort((a, b) => compareWords(a.word, b.word) || a.exam.localeCompare(b.exam) || a.wordId.localeCompare(b.wordId));
}

export function historySlice(filtered: StudiedWord[], requested: number) {
  const page = Math.min(requested, Math.max(1, Math.ceil(filtered.length / WORD_HISTORY_PAGE_SIZE)));
  return { words: filtered.slice((page - 1) * WORD_HISTORY_PAGE_SIZE, page * WORD_HISTORY_PAGE_SIZE), total: filtered.length, page, pageSize: WORD_HISTORY_PAGE_SIZE };
}

export function localHistoryPage(history: StudiedWord[], options: ReturnType<typeof historyOptions>) {
  return historySlice(filterHistory(history, options), options.page);
}

// Browsing is separate from the learning cursor and never marks a word as studied.
export function browseWordIndex(current: number, direction: -1 | 1, length: number): number | null {
  const next = current + direction;
  return next >= 0 && next < length ? next : null;
}
