import { and, asc, eq, inArray, like, notInArray, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { dailyPlanItems, dailyPlans, questionOptions, questions, questionSets, studyEvents, userAnswers, wrongbook } from "@/db/schema";
import { getSessionUser, jsonError, requireSession } from "@/lib/auth";
import { addReviewDays, chinaDateKey } from "@/lib/date";
import { assertSameOrigin } from "@/lib/request-security";
import { gradeAnswer } from "@/lib/learning-state";
import { findApprovedAiQuestion } from "@/lib/approved-ai-practice";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const exam = url.searchParams.get("exam") === "CET-6" ? "CET-6" : "CET-4";
    const allowedSections = ["listening", "cloze", "matching", "reading", "translation", "writing"] as const;
    const requestedSection = url.searchParams.get("section");
    const section = allowedSections.find((item) => item === requestedSection);
    const viewer = await getSessionUser(request);
    const limit = Math.min(50, Math.max(5, Number(url.searchParams.get("limit")) || 30));
    const db = getDb();
    const previousAnswers = viewer ? db.select({ questionId: userAnswers.questionId }).from(userAnswers)
      .where(eq(userAnswers.userId, viewer.id)) : null;
    const filters = [eq(questionSets.exam, exam), like(questionSets.id, "ai-%")];
    if (section) filters.push(eq(questionSets.sectionType, section));
    if (previousAnswers) filters.push(notInArray(questions.id, previousAnswers));
    const [answered] = viewer ? await db.select({ count: sql<number>`count(distinct ${userAnswers.questionId})` })
      .from(userAnswers).where(eq(userAnswers.userId, viewer.id)) : [];
    const rows = await db.select({
      id: questions.id,
      setId: questions.setId,
      stem: questions.stem,
      type: questions.type,
      difficulty: questions.difficulty,
      position: questions.position,
      setTitle: questionSets.title,
      section: questionSets.section,
      sectionType: questionSets.sectionType,
      directions: questionSets.directions,
      passageText: questionSets.passageText,
      wordBankJson: questionSets.wordBankJson,
      materialId: questionSets.materialId,
      audioMaterialId: questionSets.audioMaterialId,
      exam: questionSets.exam,
      year: questionSets.year,
      paperType: questionSets.paperType,
      answerMode: questions.answerMode,
      maxScore: questions.maxScore,
    }).from(questions).innerJoin(questionSets, eq(questions.setId, questionSets.id))
      .where(and(...filters))
      .orderBy(asc(questionSets.position), asc(questions.position)).limit(limit);
    const approvedRows = rows.filter((row) => !row.materialId && !row.audioMaterialId && findApprovedAiQuestion(row.id));
    const ids = approvedRows.map((row) => row.id);
    const options = ids.length
      ? await db.select().from(questionOptions).where(inArray(questionOptions.questionId, ids)).orderBy(asc(questionOptions.position))
      : [];
    const optionsByQuestion = new Map<string, Array<{ label: string; content: string }>>();
    for (const { questionId, label, content } of options) {
      const list = optionsByQuestion.get(questionId);
      if (list) list.push({ label, content });
      else optionsByQuestion.set(questionId, [{ label, content }]);
    }
    return Response.json({
      questions: approvedRows.map((row) => ({
        ...row,
        audioUrl: null,
        wordBank: JSON.parse(row.wordBankJson || "[]"),
        wordBankJson: undefined,
        options: optionsByQuestion.get(row.id) ?? [],
      })),
      access: { free: true, limit, answered: answered?.count ?? 0, contentOrigin: "ai-original", reviewStatus: "approved" },
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const { user } = await requireSession(request);
    const payload = await request.json() as { questionId?: string; answer?: string; optionContent?: string; durationSeconds?: number; selfChecked?: boolean };
    const questionId = payload.questionId?.trim() ?? "";
    const answer = payload.answer?.trim() ?? "";
    if (!questionId || !answer) return Response.json({ error: "题目和答案不能为空" }, { status: 400 });
    if (!findApprovedAiQuestion(questionId)) return Response.json({ error: "题目不存在" }, { status: 404 });
    const db = getDb();
    const [question] = await db.select({
      id: questions.id,
      answer: questions.answer,
      answerMode: questions.answerMode,
      explanation: questions.explanation,
      sectionType: questionSets.sectionType,
    }).from(questions).innerJoin(questionSets, eq(questions.setId, questionSets.id))
      .where(and(eq(questions.id, questionId), like(questionSets.id, "ai-%"))).limit(1);
    if (!question) return Response.json({ error: "题目不存在" }, { status: 404 });
    const current = typeof payload.optionContent === "string" ? findApprovedAiQuestion(questionId) : undefined;
    const selected = current?.options.find((option) => option.content === payload.optionContent);
    if (current && !selected) return Response.json({ error: "题目选项已更新，请刷新后重试" }, { status: 409 });
    const submittedAnswer = selected?.label ?? answer;
    const correctAnswer = current?.answer ?? question.answer;
    const explanation = current?.explanation ?? question.explanation;
    const isCorrect = gradeAnswer(question.answerMode, submittedAnswer, correctAnswer);
    const now = new Date();
    const dateKey = chinaDateKey(now);
    await db.insert(userAnswers).values({
      userId: user.id,
      questionId,
      answer: submittedAnswer,
      // Compatibility with the existing NOT NULL column; non-choice answers are ungraded.
      isCorrect: isCorrect === true,
      durationSeconds: Math.max(0, Math.min(3600, Number(payload.durationSeconds) || 0)),
      answeredAt: now,
    });
    if (isCorrect === true) {
      await db.update(wrongbook).set({
        correctStreak: sql`${wrongbook.correctStreak} + 1`,
        nextReviewAt: addReviewDays(7),
        lastAnswer: submittedAnswer,
        updatedAt: now,
      }).where(and(eq(wrongbook.userId, user.id), eq(wrongbook.questionId, questionId)));
    } else if (isCorrect === false) {
      await db.insert(wrongbook).values({
        userId: user.id,
        questionId,
        wrongCount: 1,
        correctStreak: 0,
        lastAnswer: submittedAnswer,
        nextReviewAt: addReviewDays(1),
        updatedAt: now,
      }).onConflictDoUpdate({
        target: [wrongbook.userId, wrongbook.questionId],
        set: { wrongCount: sql`${wrongbook.wrongCount} + 1`, correctStreak: 0, lastAnswer: submittedAnswer, nextReviewAt: addReviewDays(1), updatedAt: now },
      });
    }
    await db.insert(dailyPlans).values({ userId: user.id, planDate: dateKey, questionDone: 1, updatedAt: now })
      .onConflictDoUpdate({ target: [dailyPlans.userId, dailyPlans.planDate], set: { questionDone: sql`${dailyPlans.questionDone} + 1`, updatedAt: now } });
    const [plan] = await db.select({ id: dailyPlans.id }).from(dailyPlans).where(and(eq(dailyPlans.userId, user.id), eq(dailyPlans.planDate, dateKey))).limit(1);
    if (plan) {
      await db.insert(dailyPlanItems).values({ planId: plan.id, sectionType: question.sectionType, done: 1, correct: isCorrect ? 1 : 0 })
        .onConflictDoUpdate({ target: [dailyPlanItems.planId, dailyPlanItems.sectionType], set: { done: sql`${dailyPlanItems.done} + 1`, correct: isCorrect ? sql`${dailyPlanItems.correct} + 1` : dailyPlanItems.correct } });
    }
    await db.insert(studyEvents).values({
      userId: user.id,
      eventType: "question",
      amount: 1,
      durationSeconds: Math.max(0, Math.min(3600, Number(payload.durationSeconds) || 0)),
      eventDate: dateKey,
      createdAt: now,
    });
    return Response.json({ isCorrect, graded: isCorrect !== null, answer: correctAnswer, explanation });
  } catch (error) {
    return jsonError(error);
  }
}
