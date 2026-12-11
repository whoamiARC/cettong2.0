export type PracticeSection = "listening" | "cloze" | "matching" | "reading" | "translation" | "writing";

export type PracticeQuestion = {
  id: string;
  exam: "CET-4" | "CET-6";
  setTitle: string;
  section: string;
  sectionKey: PracticeSection;
  stem: string;
  answer: string;
  explanation: string;
  options: { label: string; content: string }[];
  context?: string;
  directions?: string;
  audioSrc?: string;
  audioLabel?: string;
  transcript?: string;
  sourceMaterialId?: string;
  sourceImages?: { src: string; alt: string }[];
  wordBank?: { label: string; content: string }[];
  answerMode?: "choice" | "self-check";
};

export const practiceSections: Array<{ key: PracticeSection; label: string; hint: string; icon: string; imported: string }> = [
  { key: "listening", label: "听力理解", hint: "新闻 / 对话 / 篇章", icon: "◖", imported: "全资料池" },
  { key: "cloze", label: "选词填空", hint: "完形词义辨析", icon: "填", imported: "全资料池" },
  { key: "matching", label: "长篇匹配", hint: "段落信息定位", icon: "配", imported: "全资料池" },
  { key: "reading", label: "仔细阅读", hint: "篇章选择题", icon: "阅", imported: "全资料池" },
  { key: "translation", label: "段落翻译", hint: "中译英自评", icon: "译", imported: "全资料池" },
  { key: "writing", label: "写作训练", hint: "审题 / 表达 / 自评", icon: "写", imported: "全资料池" },
];

export const extraQuestions: PracticeQuestion[] = [];
