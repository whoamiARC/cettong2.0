import { and, eq, gte, lt, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { dailyPlanItems, dailyPlans, questions, questionSets, studyEvents, userAnswers, userStudySettings } from "@/db/schema";
import { jsonError, requireUser } from "@/lib/auth";
import { chinaDateKey } from "@/lib/date";
import { studyRange } from "@/lib/learning-state";
import { gradingCounts } from "@/lib/learning-grading";

type SectionKey = "listening" | "cloze" | "matching" | "reading" | "translation" | "writing";
type DailyDetail = {
  questions: number;
  correct: number;
  wrong: number;
  selfChecked: number;
  words: number;
  known: number;
  again: number;
  materials: number;
  durationSeconds: number;
  sections: Partial<Record<SectionKey, number>>;
};

function emptyDetail(): DailyDetail {
  return { questions: 0, correct: 0, wrong: 0, selfChecked: 0, words: 0, known: 0, again: 0, materials: 0, durationSeconds: 0, sections: {} };
}

export async function GET(request: Request) {
  try {
    const current = await requireUser(request);
    const db = getDb();
    const now = new Date();
    const today = chinaDateKey(now);
    const [settings] = await db.select().from(userStudySettings).where(eq(userStudySettings.userId, current.user.id)).limit(1);
    const { start, end, startKey } = studyRange(today);
    const endKey = chinaDateKey(end);
    const answerDate = sql<string>`date(${userAnswers.answeredAt} / 1000, 'unixepoch', '+8 hours')`;
    const todayPlan = and(eq(dailyPlans.userId, current.user.id), eq(dailyPlans.planDate, today));
    const [, [plan], plans, sectionRows, eventRows, lifetimeRows, gradingRows, answeredRows, todayItems] = await db.batch([
      db.insert(dailyPlans).values({ userId: current.user.id, planDate: today, questionTarget: settings?.questionTarget ?? 30, wordTarget: settings?.wordTarget ?? 20, updatedAt: now }).onConflictDoNothing(),
      db.select().from(dailyPlans).where(todayPlan).limit(1),
      db.select({
        date: dailyPlans.planDate,
        questions: dailyPlans.questionDone,
        words: dailyPlans.wordDone,
        known: dailyPlans.wordKnown,
        again: dailyPlans.wordAgain,
      }).from(dailyPlans).where(and(eq(dailyPlans.userId, current.user.id), gte(dailyPlans.planDate, startKey), lt(dailyPlans.planDate, endKey))),
      db.select({
        date: dailyPlans.planDate,
        section: dailyPlanItems.sectionType,
        done: dailyPlanItems.done,
        correct: dailyPlanItems.correct,
      }).from(dailyPlanItems).innerJoin(dailyPlans, eq(dailyPlanItems.planId, dailyPlans.id))
        .where(and(eq(dailyPlans.userId, current.user.id), gte(dailyPlans.planDate, startKey), lt(dailyPlans.planDate, endKey))),
      db.select({
        date: studyEvents.eventDate,
        durationSeconds: sql<number>`sum(${studyEvents.durationSeconds})`,
        materials: sql<number>`sum(case when ${studyEvents.eventType} = 'material' then ${studyEvents.amount} else 0 end)`,
      }).from(studyEvents).where(and(eq(studyEvents.userId, current.user.id), gte(studyEvents.eventDate, startKey), lt(studyEvents.eventDate, endKey)))
        .groupBy(studyEvents.eventDate),
      db.select({
        words: sql<number>`coalesce(sum(${dailyPlans.wordDone}), 0)`,
      }).from(dailyPlans).where(eq(dailyPlans.userId, current.user.id)),
      db.select({ date: answerDate, section: questionSets.sectionType, ...gradingCounts(sql`${questions.answerMode}`, sql`${userAnswers.isCorrect}`) })
        .from(userAnswers).innerJoin(questions, eq(userAnswers.questionId, questions.id)).innerJoin(questionSets, eq(questions.setId, questionSets.id))
        .where(and(eq(userAnswers.userId, current.user.id), gte(userAnswers.answeredAt, start), lt(userAnswers.answeredAt, end)))
        .groupBy(answerDate, questionSets.sectionType),
      db.select({ questionId: userAnswers.questionId }).from(userAnswers).where(eq(userAnswers.userId, current.user.id)).groupBy(userAnswers.questionId),
      db.select({ item: dailyPlanItems }).from(dailyPlanItems).innerJoin(dailyPlans, eq(dailyPlans.id, dailyPlanItems.planId)).where(todayPlan),
    ]);
    const dailyDetails: Record<string, DailyDetail> = {};
    const todayCorrect = new Map<string, number>();
    for (const row of plans) {
      dailyDetails[row.date] = {
        ...emptyDetail(),
        questions: Number(row.questions || 0),
        words: Number(row.words || 0),
        known: Number(row.known || 0),
        again: Number(row.again || 0),
      };
    }
    for (const row of sectionRows) {
      const detail = dailyDetails[row.date] ?? (dailyDetails[row.date] = emptyDetail());
      detail.sections[row.section as SectionKey] = Number(row.done || 0);
    }
    for (const row of gradingRows) {
      const detail = dailyDetails[row.date] ?? (dailyDetails[row.date] = emptyDetail());
      detail.correct += Number(row.correct || 0);
      detail.wrong += Number(row.wrong || 0);
      detail.selfChecked += Number(row.selfChecked || 0);
      if (row.date === today) todayCorrect.set(row.section, Number(row.correct ?? 0));
    }
    for (const row of eventRows) {
      const detail = dailyDetails[row.date] ?? (dailyDetails[row.date] = emptyDetail());
      detail.durationSeconds = Number(row.durationSeconds || 0);
      detail.materials = Number(row.materials || 0);
    }
    const rows = Object.entries(dailyDetails).map(([date, detail]) => ({ date, amount: detail.questions + detail.words + detail.materials }));
    const planItems = todayItems.map(({ item }) => ({ ...item, correct: todayCorrect.get(item.sectionType) ?? 0 }));
    return Response.json({ plan, planItems, settings: settings ?? null, heatmap: rows, dailyDetails, totals: { words: Number(lifetimeRows[0]?.words ?? 0) }, answeredIds: answeredRows.map((row) => row.questionId), membership: current.membership, rangeDays: 365 });
  } catch (error) {
    return jsonError(error);
  }
}
