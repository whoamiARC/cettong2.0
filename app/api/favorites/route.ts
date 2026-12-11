import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { favorites, materials, questions, questionSets, vocabulary } from "@/db/schema";
import { jsonError, requireSession } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/request-security";
import { publishedExamMaterial, publishedExamMaterialFilter } from "@/lib/published-exam-materials";

export async function GET(request: Request) {
  try {
    const { user } = await requireSession(request);
    const db = getDb();
    const items = await db.select().from(favorites).where(eq(favorites.userId, user.id)).orderBy(desc(favorites.createdAt)).limit(200);
    const questionIds = items.filter((item) => item.targetType === "question").map((item) => item.targetId);
    const wordIds = items.filter((item) => item.targetType === "word").map((item) => item.targetId);
    const materialIds = items.filter((item) => item.targetType === "material").map((item) => item.targetId);
    const questionItems = questionIds.length ? await db.select({ id: questions.id, title: questions.stem, subtitle: questionSets.title, detail: questions.explanation }).from(questions).innerJoin(questionSets, eq(questions.setId, questionSets.id)).where(inArray(questions.id, questionIds)) : [];
    const wordItems = wordIds.length ? await db.select({ id: vocabulary.id, title: vocabulary.word, subtitle: vocabulary.phonetic, detail: vocabulary.meaning }).from(vocabulary).where(inArray(vocabulary.id, wordIds)) : [];
    const materialItems = materialIds.length ? await db.select({ id: materials.id, title: materials.title, subtitle: materials.category, detail: materials.format }).from(materials).where(and(inArray(materials.id, materialIds), publishedExamMaterialFilter)) : [];
    const publishedIds = new Set(materialItems.map((item) => item.id));
    const details = new Map([...questionItems, ...wordItems, ...materialItems].map((item) => [item.id, item]));
    return Response.json({ favorites: items.filter((item) => item.targetType !== "material" || publishedIds.has(item.targetId)).map((item) => {
      const linked = details.get(item.targetId);
      return { ...item, title: item.title || linked?.title || "", subtitle: item.subtitle || linked?.subtitle || "", detail: item.detail || linked?.detail || "" };
    }) });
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
    if (payload.targetType === "material" && !publishedExamMaterial(payload.targetId)) {
      return Response.json({ error: "资料已下架" }, { status: 404 });
    }
    const metadata = { title: payload.title?.slice(0, 500) ?? "", subtitle: payload.subtitle?.slice(0, 500) ?? "", detail: payload.detail?.slice(0, 2000) ?? "" };
    await db.insert(favorites).values({ userId: user.id, targetType: payload.targetType!, targetId: payload.targetId, ...metadata, createdAt: new Date() })
      .onConflictDoUpdate({ target: [favorites.userId, favorites.targetType, favorites.targetId], set: metadata });
    return Response.json({ active: true });
  } catch (error) {
    return jsonError(error);
  }
}
