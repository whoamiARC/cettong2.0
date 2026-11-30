import { speakingReadingBank } from "./speaking-reading-bank.ts";
import { speakingStatementBank } from "./speaking-statement-bank.ts";

type SpeakingTaskBase = {
  id: string;
  title: string;
  instruction: string;
  preparationSeconds: number;
  answerSeconds: number;
  coaching: readonly string[];
};

export type SpeakingTask = SpeakingTaskBase & (
  | { exam: "CET-4"; kind: "reading"; passage: string }
  | { exam: "CET-6"; kind: "statement"; situation: string; points: readonly string[]; sample: string }
);

export const speakingTasks: readonly SpeakingTask[] = [
  {
    id: "speaking-c4-library",
    exam: "CET-4",
    kind: "reading",
    title: "让图书馆更好用",
    instruction: "Please read the following passage aloud.",
    preparationSeconds: 45,
    answerSeconds: 60,
    passage: "The university library used to close at eight every evening. Last term, a group of students asked for a quiet place to study after their evening classes. Instead of keeping the whole building open, the library opened one room on the ground floor until ten. Students could bring their own books and use the shared desks, but they had to leave the room tidy. Staff collected feedback for four weeks. Many students said the extra hours helped them plan their study time. Some also suggested putting clearer signs near the entrance. The library decided to keep the room open during the examination period and to review the arrangement again at the end of the term.",
    coaching: ["长句先找主干。读到 Instead of keeping the whole building open 后可以短停，再读图书馆实际采取的办法。", "把 at eight 和 until ten 读清楚，让听者听出开放时间的变化。"],
  },
  {
    id: "speaking-c4-garden",
    exam: "CET-4",
    kind: "reading",
    title: "校园共享花园",
    instruction: "Please read the following passage aloud.",
    preparationSeconds: 45,
    answerSeconds: 60,
    passage: "A small garden behind the science building has become a meeting place for students. At first, only a few volunteers came on Saturday mornings. They brought seeds from home and wrote simple instructions for anyone who wanted to help. As more people joined, the group set up a notice board to show when the plants needed water. Students who had never grown vegetables began to ask questions and share what they had learned. Not everything went well. A week of heavy rain damaged some young plants, and the volunteers had to start again. By the end of the term, the garden had produced enough vegetables for a shared lunch. The group plans to welcome new members next spring.",
    coaching: ["按时间线读。At first、As more people joined 和 By the end of the term 前后留出自然停顿。", "Not everything went well 是转折，可以单独读成一句，再解释发生了什么。"],
  },
  {
    id: "speaking-c6-library-hours",
    exam: "CET-6",
    kind: "statement",
    title: "图书馆该延长开放吗？",
    instruction: "Give a short talk based on the situation and the prompts below.",
    preparationSeconds: 60,
    answerSeconds: 90,
    situation: "Your university is considering keeping part of its library open until midnight during the examination period.",
    points: ["State whether you support the plan.", "Explain one benefit and one practical difficulty.", "Suggest a way to make the plan work."],
    sample: "I support keeping part of the library open later during the examination period. Some students have evening classes or share noisy rooms, so a quiet study space would help them use their time better. However, keeping the whole building open would increase staffing and energy costs. One solution would be to open only a ground-floor study room and limit the trial to the weeks before exams. The university could count how many students use the room and ask them when they usually leave. If demand is low after eleven, it could close earlier. This would give students more flexibility while allowing the university to keep the costs under control.",
    coaching: ["先用 I support… 或 I would prefer… 明确立场，再给一个校园里的具体例子。", "用 However 引出成本或管理难点，最后用 One solution would be… 给出可执行的方案。"],
  },
  {
    id: "speaking-c6-phone-use",
    exam: "CET-6",
    kind: "statement",
    title: "课堂上该限制手机吗？",
    instruction: "Give a short talk based on the situation and the prompts below.",
    preparationSeconds: 60,
    answerSeconds: 90,
    situation: "Your department is discussing a policy that would ask students to put away their phones during most lessons.",
    points: ["Give your opinion on the proposed policy.", "Describe how phones can both help and disrupt learning.", "Suggest a practical rule for your department."],
    sample: "I would support a flexible rule about phones in class. Messages and social media can distract students, especially when the teacher is explaining a difficult idea. At the same time, phones can be useful for looking up a word or taking part in a class poll. A complete ban would also create problems for students who use accessibility tools. I would ask students to keep phones out of sight during explanations and to use them when the teacher gives a specific task. Teachers could make exceptions when a student needs one for learning or an urgent situation. This approach would protect attention without taking away useful tools.",
    coaching: ["说清两个方向。手机怎样干扰课堂，又在哪种具体任务里能帮助学习。", "结尾给出一条能执行的规则，说明什么时候收起、什么时候可以用。"],
  },
  ...speakingReadingBank.map(([slug, title, passage, coaching]): SpeakingTask => ({
    id: `speaking-c4-${slug}`,
    exam: "CET-4",
    kind: "reading",
    title,
    instruction: "Please read the following passage aloud.",
    preparationSeconds: 45,
    answerSeconds: 60,
    passage,
    coaching,
  })),
  ...speakingStatementBank.map(([slug, title, situation, points, sample, coaching]): SpeakingTask => ({
    id: `speaking-c6-${slug}`,
    exam: "CET-6",
    kind: "statement",
    title,
    instruction: "Give a short talk based on the situation and the prompts below.",
    preparationSeconds: 60,
    answerSeconds: 90,
    situation,
    points,
    sample,
    coaching,
  })),
];

export type SpeakingFeedback = {
  transcript: string;
  covered: string;
  improvements: string[];
  practiceLines: string[];
  speechProof?: string;
  practiceOnly?: boolean;
};

export const SPEAKING_PRACTICE_LINE_MAX = 160;
export const SPEAKING_PACK = { credits: 10, priceFen: 1000 } as const;
export const speakingSentences = (passage: string) => passage.split(/(?<=[.!?])\s+/);

export const SPEAKING_RECORDING_MAX_BYTES = 2 * 1024 * 1024;
export const SPEAKING_ASR_SAMPLE_RATE = 16000;
export const SPEAKING_ASR_MAX_SECONDS = 120;
export const SPEAKING_ASR_MAX_BYTES = 44 + 2 * SPEAKING_ASR_SAMPLE_RATE * SPEAKING_ASR_MAX_SECONDS;
export const speakingAudioExtensions: Readonly<Record<string, string>> = {
  webm: "audio/webm",
  ogg: "audio/ogg",
  opus: "audio/ogg",
  mp4: "audio/mp4",
  m4a: "audio/mp4",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  aac: "audio/aac",
};

export const speakingAudioTypes = new Set([...Object.values(speakingAudioExtensions), "audio/x-wav"]);
