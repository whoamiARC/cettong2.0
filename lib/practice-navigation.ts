import type { PracticeQuestion, PracticeSection } from "./practice-content";

type QuestionGroup = { questions: { id: string }[] };
type PracticeSet = { title: string; questions: PracticeQuestion[] };
const emptySets: PracticeSet[] = [];

export function indexPracticeBank(bank: PracticeQuestion[]) {
  const questions = new Map<string, PracticeQuestion>();
  const sections = new Map<string, Map<string, PracticeSet>>();
  for (const question of bank) {
    if (!questions.has(question.id)) questions.set(question.id, question);
    const key = `${question.exam}:${question.sectionKey}`;
    let sets = sections.get(key);
    if (!sets) {
      sets = new Map();
      sections.set(key, sets);
    }
    let set = sets.get(question.setTitle);
    if (!set) {
      set = { title: question.setTitle, questions: [] };
      sets.set(set.title, set);
    }
    set.questions.push(question);
  }
  const indexedSets = new Map(Array.from(sections, ([key, sets]) => [key, [...sets.values()]] as const));
  return {
    questionById: (id: string) => questions.get(id),
    getPracticeSets: (exam: PracticeQuestion["exam"], section: PracticeSection) => indexedSets.get(`${exam}:${section}`) ?? emptySets,
  };
}

/** Return an index in the existing order: saved numeric cursors must never shift. */
export function preferredPracticeSetIndex(sets: readonly QuestionGroup[], answered: ReadonlySet<string>): number {
  const available = (set: QuestionGroup) => set.questions.some((question) => !answered.has(question.id));
  const examStyle = sets.findIndex((set) => set.questions[0]?.id.startsWith("ai-v4-") && available(set));
  return examStyle >= 0 ? examStyle : sets.findIndex(available);
}

export function followingPracticeSetIndex(sets: readonly QuestionGroup[], current: number, answered: ReadonlySet<string>): number {
  for (let step = 1; step < sets.length; step++) {
    const index = (Math.max(0, current) + step) % sets.length;
    if (sets[index].questions.some((question) => !answered.has(question.id))) return index;
  }
  return -1;
}
