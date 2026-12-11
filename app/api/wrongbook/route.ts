import { and, asc, eq, gt } from "drizzle-orm";
import { getDb } from "@/db";
import { questions, questionSets, vocabulary, wordProgress, wrongbook } from "@/db/schema";
import { jsonError, requireSession } from "@/lib/auth";
import { findApprovedAiQuestion } from "@/lib/approved-ai-practice";

export async function GET(request: Request) {
  try {
    const { user } = await requireSession(request);
    const db = getDb();
    const rows = await db.select({
      questionId: wrongbook.questionId,
      stem: questions.stem,
      answer: questions.answer,
      explanation: questions.explanation,
      setTitle: questionSets.title,
      exam: questionSets.exam,
      wrongCount: wrongbook.wrongCount,
      correctStreak: wrongbook.correctStreak,
      nextReviewAt: wrongbook.nextReviewAt,
      updatedAt: wrongbook.updatedAt,
    }).from(wrongbook).innerJoin(questions, eq(wrongbook.questionId, questions.id))
      .innerJoin(questionSets, eq(questions.setId, questionSets.id))
      .where(eq(wrongbook.userId, user.id)).orderBy(asc(wrongbook.nextReviewAt)).limit(200);
    const words = await db.select({
      wordId: wordProgress.wordId,
      word: vocabulary.word,
      phonetic: vocabulary.phonetic,
      meaning: vocabulary.meaning,
      exam: vocabulary.exam,
      wrongCount: wordProgress.wrongCount,
      mastery: wordProgress.mastery,
      nextReviewAt: wordProgress.nextReviewAt,
    }).from(wordProgress).innerJoin(vocabulary, eq(wordProgress.wordId, vocabulary.id))
      .where(and(eq(wordProgress.userId, user.id), gt(wordProgress.wrongCount, 0))).orderBy(asc(wordProgress.nextReviewAt)).limit(200);
    const items = rows.flatMap((row) => {
      const question = findApprovedAiQuestion(row.questionId);
      if (!question) return [];
      return [{ ...row, stem: question.stem, answer: question.answer, explanation: question.explanation, setTitle: question.setTitle }];
    });
    return Response.json({ items, words });
  } catch (error) {
    return jsonError(error);
  }
}
