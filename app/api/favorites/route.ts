import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { favorites, questions, questionSets, vocabulary } from "@/db/schema";
import { jsonError, requireSession } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/request-security";
import { findApprovedAiQuestion } from "@/lib/approved-ai-practice";

export async function GET(request: Request) {
  try {
    const { user } = await requireSession(request);
    const db = getDb();
    // One bounded query, even for a full book of 200 entries. Keep custom
    // saved text and use catalog data only for missing fields.
    const rows = await db.select({
      item: favorites,
      questionTitle: questions.stem, setTitle: questionSets.title, explanation: questions.explanation,
      word: vocabulary.word, phonetic: vocabulary.phonetic, meaning: vocabulary.meaning,
    }).from(favorites)
      .leftJoin(questions, and(eq(favorites.targetType, "question"), eq(favorites.targetId, questions.id)))
      .leftJoin(questionSets, eq(questions.setId, questionSets.id))
      .leftJoin(vocabulary, and(eq(favorites.targetType, "word"), eq(favorites.targetId, vocabulary.id)))
      .where(and(eq(favorites.userId, user.id), inArray(favorites.targetType, ["question", "word"])))
      .orderBy(desc(favorites.createdAt)).limit(200);
    const results = rows.flatMap(({ item, questionTitle, setTitle, explanation, word, phonetic, meaning }) => {
      const isWord = item.targetType === "word";
      if (!isWord && !findApprovedAiQuestion(item.targetId)) return [];
      return [{
        ...item,
        title: item.title || (isWord ? word : questionTitle) || "",
        subtitle: item.subtitle || (isWord ? phonetic : setTitle) || "",
        detail: item.detail || (isWord ? meaning : explanation) || "",
      }];
    });
    return Response.json({ favorites: results });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const { user } = await requireSession(request);
    const payload = await request.json() as { targetType?: "question" | "material" | "word"; targetId?: string; active?: boolean; title?: string; subtitle?: string; detail?: string };
    if (!payload.targetId || !["question", "material", "word"].includes(payload.targetType ?? "")) {
      return Response.json({ error: "收藏对象无效" }, { status: 400 });
    }
    const db = getDb();
    const where = and(eq(favorites.userId, user.id), eq(favorites.targetType, payload.targetType!), eq(favorites.targetId, payload.targetId));
    if (payload.active === false) {
      await db.delete(favorites).where(where);
      return Response.json({ active: false });
    }
    if (payload.targetType === "material" || (payload.targetType === "question" && !findApprovedAiQuestion(payload.targetId))) {
      return Response.json({ error: "收藏内容已下架" }, { status: 404 });
    }
    const metadata = { title: payload.title?.slice(0, 500) ?? "", subtitle: payload.subtitle?.slice(0, 500) ?? "", detail: payload.detail?.slice(0, 2000) ?? "" };
    await db.insert(favorites).values({ userId: user.id, targetType: payload.targetType!, targetId: payload.targetId, ...metadata, createdAt: new Date() })
      .onConflictDoUpdate({ target: [favorites.userId, favorites.targetType, favorites.targetId], set: metadata });
    return Response.json({ active: true });
  } catch (error) {
    return jsonError(error);
  }
}
