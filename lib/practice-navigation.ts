type QuestionGroup = { questions: { id: string }[] };

/** Return an index in the existing order: saved numeric cursors must never shift. */
export function preferredPracticeSetIndex(sets: QuestionGroup[], answered: ReadonlySet<string>): number {
  const available = (set: QuestionGroup) => set.questions.some((question) => !answered.has(question.id));
  const examStyle = sets.findIndex((set) => set.questions[0]?.id.startsWith("ai-v4-") && available(set));
  return examStyle >= 0 ? examStyle : sets.findIndex(available);
}

export function followingPracticeSetIndex(sets: QuestionGroup[], current: number, answered: ReadonlySet<string>): number {
  for (let step = 1; step < sets.length; step++) {
    const index = (Math.max(0, current) + step) % sets.length;
    if (sets[index].questions.some((question) => !answered.has(question.id))) return index;
  }
  return -1;
}
