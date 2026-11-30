import type { PracticeQuestion } from "./practice-content";

// A passage can contain several questions. Question IDs must not restart its audio.
export function listeningMaterialKey(question: Pick<PracticeQuestion, "exam" | "setTitle" | "sectionKey" | "audioSrc" | "transcript">): string {
  if (question.audioSrc) return JSON.stringify(["recorded", question.audioSrc]);
  if (question.sectionKey !== "listening" || !question.transcript) return "";
  return JSON.stringify(["generated", question.exam, question.setTitle, question.transcript]);
}
