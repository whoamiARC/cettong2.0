import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { dailyPlans, studyEvents, vocabulary, wordProgress } from "@/db/schema";
import { getSessionUser, jsonError, requireSession } from "@/lib/auth";
import { addReviewDays, chinaDateKey } from "@/lib/date";
import { assertSameOrigin } from "@/lib/request-security";

const bankCounts = new Map<string, { total: number; expires: number }>();
// Only catalog rows are shared. Personal progress is always read for this request.
const batches = new Map<string, { words: (typeof vocabulary.$inferSelect)[]; expires: number }>();

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const exam = url.searchParams.get("exam") === "CET-6" ? "CET-6" : "CET-4";
    const mode = url.searchParams.get("mode") === "random" ? "random" : "sequential";
    const viewer = await getSessionUser(request);
    const limit = Math.max(1, Math.min(220, Math.trunc(Number(url.searchParams.get("limit"))) || 60));
    const db = getDb();
    const wordId = url.searchParams.get("wordId")?.trim();
    if (wordId) {
      if (wordId.length > 150) return Response.json({ error: "单词标识无效" }, { status: 400 });
      const selected = /^selected-word:(CET-[46]):([A-Za-z][A-Za-z'-]{1,30})$/.exec(wordId);
      const [word] = await db.select().from(vocabulary).where(selected
        ? and(eq(vocabulary.exam, selected[1] === "CET-6" ? "CET-6" : "CET-4"), eq(vocabulary.word, selected[2].toLowerCase()))
        : eq(vocabulary.id, wordId)).limit(1);
      if (!word) return Response.json({ error: "词库暂未收录这个词，请回到收藏本结合原句复习" }, { status: 404 });
      const [progress] = viewer ? await db.select().from(wordProgress).where(and(eq(wordProgress.userId, viewer.id), eq(wordProgress.wordId, word.id))).limit(1) : [];
      return Response.json({ targetWord: { ...word, progress: progress ?? null } });
    }
    let count = bankCounts.get(exam);
    if (!count || count.expires <= Date.now()) {
      const [row] = await db.select({ total: sql<number>`count(*)` }).from(vocabulary).where(eq(vocabulary.exam, exam));
      count = { total: Number(row.total), expires: Date.now() + 60_000 };
      bankCounts.set(exam, count);
    }
    const total = count.total;
    const inputCursor = Number(url.searchParams.get("cursor"));
    const rawCursor = Number.isSafeInteger(inputCursor) && inputCursor >= 0 ? inputCursor : 0;
    const cursor = total ? rawCursor % total : 0;
    const randomWordOrder = sql<number>`abs((((${vocabulary.frequency} + 1) * 1103515245) + (coalesce(unicode(substr(${vocabulary.word}, 1, 1)), 0) * 12345) + (coalesce(unicode(substr(${vocabulary.word}, 2, 1)), 0) * 2654435761) + (coalesce(unicode(substr(${vocabulary.word}, -1, 1)), 0) * 40503) + (length(${vocabulary.word}) * 97)) % 2147483647)`;
    const loadWords = (take: number, offset = 0) => mode === "random"
      ? db.select().from(vocabulary).where(eq(vocabulary.exam, exam)).orderBy(randomWordOrder, asc(vocabulary.word)).limit(take).offset(offset)
      : db.select().from(vocabulary).where(eq(vocabulary.exam, exam)).orderBy(desc(vocabulary.frequency), asc(vocabulary.word)).limit(take).offset(offset);
    const pageKey = [exam, mode, cursor, limit, total].join(":");
    const cached = batches.get(pageKey);
    let words: (typeof vocabulary.$inferSelect)[];
    if (cached && cached.expires > Date.now()) {
      words = cached.words;
    } else {
      const take = Math.min(limit, total);
      words = take ? await loadWords(take, cursor) : [];
      const remaining = take - words.length;
      if (remaining > 0 && cursor > 0) words.push(...await loadWords(Math.min(remaining, cursor)));
      if (batches.size >= 32) batches.delete(batches.keys().next().value!);
      batches.set(pageKey, { words, expires: count.expires });
    }
    const progress = new Map<string, typeof wordProgress.$inferSelect>();
    if (viewer && words.length) {
      for (let offset = 0; offset < words.length; offset += 90) {
        const ids = words.slice(offset, offset + 90).map((word) => word.id);
        const rows = await db.select().from(wordProgress).where(and(eq(wordProgress.userId, viewer.id), inArray(wordProgress.wordId, ids)));
        for (const row of rows) progress.set(row.wordId, row);
      }
    }
    return Response.json({
      words: words.map((word) => ({ ...word, progress: progress.get(word.id) ?? null })),
      bank: { exam, mode, total, cursor, nextCursor: total ? (cursor + words.length) % total : 0 },
      access: { free: true, limit },
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const { user } = await requireSession(request);
    const payload = await request.json() as { wordId?: string; result?: "again" | "known"; action?: "finish" | "increase"; amount?: number; durationSeconds?: number };
    const now = new Date();
    const db = getDb();
    const dateKey = chinaDateKey(now);

    if (payload.action === "finish") {
      const [plan] = await db.insert(dailyPlans).values({ userId: user.id, planDate: dateKey, wordSessionFinished: true, updatedAt: now })
        .onConflictDoUpdate({ target: [dailyPlans.userId, dailyPlans.planDate], set: { wordSessionFinished: true, updatedAt: now } }).returning();
      return Response.json({ ok: true, plan });
    }
    if (payload.action === "increase") {
      const amount = Math.max(5, Math.min(50, Number(payload.amount) || 10));
      const [plan] = await db.insert(dailyPlans).values({ userId: user.id, planDate: dateKey, wordTarget: 20 + amount, wordSessionFinished: false, updatedAt: now })
        .onConflictDoUpdate({
          target: [dailyPlans.userId, dailyPlans.planDate],
          set: { wordTarget: sql`min(200, ${dailyPlans.wordTarget} + ${amount})`, wordSessionFinished: false, updatedAt: now },
        }).returning();
      return Response.json({ ok: true, plan });
    }

    if (!payload.wordId || !["again", "known"].includes(payload.result ?? "")) return Response.json({ error: "学习记录无效" }, { status: 400 });
    const known = payload.result === "known";
    await db.insert(wordProgress).values({
      userId: user.id,
      wordId: payload.wordId,
      status: known ? "learning" : "new",
      mastery: known ? 25 : 0,
      reviewCount: 1,
      wrongCount: known ? 0 : 1,
      nextReviewAt: addReviewDays(known ? 3 : 1),
      lastReviewedAt: now,
    }).onConflictDoUpdate({
      target: [wordProgress.userId, wordProgress.wordId],
      set: {
        status: known ? "learning" : "new",
        mastery: known ? sql`min(100, ${wordProgress.mastery} + 25)` : sql`max(0, ${wordProgress.mastery} - 10)`,
        reviewCount: sql`${wordProgress.reviewCount} + 1`,
        wrongCount: known ? wordProgress.wrongCount : sql`${wordProgress.wrongCount} + 1`,
        nextReviewAt: addReviewDays(known ? 3 : 1),
        lastReviewedAt: now,
      },
    });
    await db.insert(dailyPlans).values({ userId: user.id, planDate: dateKey, wordDone: 1, wordKnown: known ? 1 : 0, wordAgain: known ? 0 : 1, updatedAt: now })
      .onConflictDoUpdate({
        target: [dailyPlans.userId, dailyPlans.planDate],
        set: {
          wordDone: sql`${dailyPlans.wordDone} + 1`,
          wordKnown: known ? sql`${dailyPlans.wordKnown} + 1` : dailyPlans.wordKnown,
          wordAgain: known ? dailyPlans.wordAgain : sql`${dailyPlans.wordAgain} + 1`,
          wordSessionFinished: false,
          updatedAt: now,
        },
      });
    await db.insert(studyEvents).values({
      userId: user.id,
      eventType: "word",
      amount: 1,
      durationSeconds: Math.max(0, Math.min(900, Number(payload.durationSeconds) || 0)),
      eventDate: dateKey,
      createdAt: now,
    });
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
