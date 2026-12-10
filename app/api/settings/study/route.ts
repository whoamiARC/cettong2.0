import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { dailyPlans, userStudySettings } from "@/db/schema";
import { jsonError, requireSession } from "@/lib/auth";
import { chinaDateKey } from "@/lib/date";
import { assertSameOrigin } from "@/lib/request-security";

const defaultDistribution = { listening: 5, cloze: 5, matching: 5, reading: 10, translation: 2, writing: 3 };

export async function GET(request: Request) {
  try {
    const { user } = await requireSession(request);
    const [settings] = await getDb().select().from(userStudySettings).where(eq(userStudySettings.userId, user.id)).limit(1);
    return Response.json({ settings: settings ? { ...settings, distribution: JSON.parse(settings.distributionJson) } : { exam: "CET-4", questionTarget: 30, wordTarget: 20, distribution: defaultDistribution } });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const { user } = await requireSession(request);
    const payload = await request.json() as { exam?: "CET-4" | "CET-6"; questionTarget?: number; wordTarget?: number; distribution?: Record<string, number> };
    const questionTarget = Math.max(5, Math.min(200, Number(payload.questionTarget) || 30));
    const wordTarget = Math.max(5, Math.min(200, Number(payload.wordTarget) || 20));
    const distribution = Object.fromEntries(Object.entries({ ...defaultDistribution, ...(payload.distribution ?? {}) }).map(([key, value]) => [key, Math.max(0, Math.min(100, Number(value) || 0))]));
    const values = { userId: user.id, exam: payload.exam === "CET-6" ? "CET-6" as const : "CET-4" as const, questionTarget, wordTarget, distributionJson: JSON.stringify(distribution), updatedAt: new Date() };
    const db = getDb();
    const [settings] = await db.insert(userStudySettings).values(values).onConflictDoUpdate({ target: userStudySettings.userId, set: values }).returning();
    const planDate = chinaDateKey(values.updatedAt);
    await db.insert(dailyPlans).values({ userId: user.id, planDate, questionTarget, wordTarget, updatedAt: values.updatedAt })
      .onConflictDoUpdate({ target: [dailyPlans.userId, dailyPlans.planDate], set: { questionTarget, wordTarget, updatedAt: values.updatedAt } });
    return Response.json({ settings: { ...settings, distribution } });
  } catch (error) {
    return jsonError(error);
  }
}
