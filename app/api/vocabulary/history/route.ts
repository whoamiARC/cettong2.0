import { and, asc, eq, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { vocabulary, wordProgress } from "@/db/schema";
import { jsonError, requireSession } from "@/lib/auth";
import { historyOptions, WORD_HISTORY_PAGE_SIZE } from "@/lib/word-history";

export async function GET(request: Request) {
  try {
    const { user } = await requireSession(request);
    const options = historyOptions(new URL(request.url).searchParams);
    const db = getDb();
    // Both "known" and "again" create progress rows; legacy status "new" is also studied.
    const condition = and(
      eq(wordProgress.userId, user.id),
      options.exam ? eq(vocabulary.exam, options.exam) : undefined,
      options.query ? or(sql`instr(lower(${vocabulary.word}), lower(${options.query})) > 0`, sql`instr(${vocabulary.meaning}, ${options.query}) > 0`) : undefined,
    );
    const [count] = await db.select({ total: sql<number>`count(*)` }).from(wordProgress)
      .innerJoin(vocabulary, eq(wordProgress.wordId, vocabulary.id)).where(condition);
    const total = Number(count?.total ?? 0);
    const page = Math.min(options.page, Math.max(1, Math.ceil(total / WORD_HISTORY_PAGE_SIZE)));
    const words = await db.select({
      wordId: wordProgress.wordId, word: vocabulary.word, phonetic: vocabulary.phonetic,
      meaning: vocabulary.meaning, exam: vocabulary.exam, mastery: wordProgress.mastery,
      reviewCount: wordProgress.reviewCount, lastReviewedAt: wordProgress.lastReviewedAt,
    }).from(wordProgress).innerJoin(vocabulary, eq(wordProgress.wordId, vocabulary.id))
      .where(condition).orderBy(asc(vocabulary.word), asc(vocabulary.exam), asc(wordProgress.wordId))
      .limit(WORD_HISTORY_PAGE_SIZE).offset((page - 1) * WORD_HISTORY_PAGE_SIZE);
    return Response.json({ words, total, page, pageSize: WORD_HISTORY_PAGE_SIZE }, { headers: { "Cache-Control": "private, no-store", Vary: "Cookie" } });
  } catch (error) {
    const response = jsonError(error);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }
}
