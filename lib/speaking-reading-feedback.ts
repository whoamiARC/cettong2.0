import { speakingSentences, type SpeakingFeedback, type SpeakingTask } from "@/lib/speaking-tasks";

const numbers = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];

function words(text: string) {
  return (text.match(/[a-z]+(?:['’][a-z]+)*|\d+/gi) ?? []).map((word) => ({
    word,
    key: /^\d+$/.test(word) ? numbers[Number(word)] ?? word : word.toLowerCase().replaceAll("’", "'"),
  }));
}

export function readingFeedback(task: Extract<SpeakingTask, { kind: "reading" }>, transcript: string): Pick<SpeakingFeedback, "covered" | "improvements" | "practiceLines"> {
  const sentences = speakingSentences(task.passage);
  const original = sentences.flatMap((sentence, line) => words(sentence).map((token) => ({ ...token, line })));
  const heard = words(transcript);
  const width = heard.length + 1;
  const lengths = new Uint16Array((original.length + 1) * width);

  // Find the longest common sequence of words, including spoken and numeric forms of times.
  for (let i = original.length - 1; i >= 0; i--) {
    for (let j = heard.length - 1; j >= 0; j--) {
      lengths[i * width + j] = original[i].key === heard[j].key
        ? 1 + lengths[(i + 1) * width + j + 1]
        : Math.max(lengths[(i + 1) * width + j], lengths[i * width + j + 1]);
    }
  }

  if (lengths[0] < 4 || lengths[0] < Math.min(heard.length, original.length) * 0.55) {
    return {
      covered: "这段转写暂时无法和原文可靠对应。",
      improvements: ["回听开头，确认录音清楚后，从原文第一句完整读一遍。"],
      practiceLines: sentences.slice(0, 2),
    };
  }

  const matched: number[] = [];
  for (let i = 0, j = 0; i < original.length && j < heard.length;) {
    if (original[i].key === heard[j].key) {
      matched.push(i++);
      j++;
    } else if (lengths[(i + 1) * width + j] > lengths[i * width + j + 1]) i++;
    else j++;
  }

  const first = matched[0];
  const last = matched[matched.length - 1];
  const lastLine = original[last].line;
  const improvements: string[] = [];
  const practice = new Set<number>();
  for (let match = 1; match < matched.length && improvements.length < 2; match++) {
    const start = matched[match - 1] + 1;
    const end = matched[match];
    if (end - start < 2) continue;
    const line = original[start].line;
    const phrase = original.slice(start, end).filter((token) => token.line === line).slice(0, 8).map((token) => token.word).join(" ");
    if (!phrase || practice.has(line)) continue;
    improvements.push(`回听第 ${line + 1} 句的「${phrase}」，对照原文确认后，把这句完整跟读一遍。`);
    practice.add(line);
  }

  const nextLine = original[last + 1]?.line;
  if (improvements.length < 2 && nextLine !== undefined) {
    improvements.push(nextLine === lastLine
      ? `录音的转写到第 ${lastLine + 1} 句中间。下次把这一句读完整，再继续往下读。`
      : `下一遍可以从第 ${nextLine + 1} 句接着读，练习把后面的内容连起来。`);
    practice.add(nextLine);
  }
  if (!improvements.length) improvements.push(task.coaching[0]);
  practice.add(lastLine);
  if (practice.size < 2) practice.add(lastLine > 0 ? lastLine - 1 : lastLine + 1);

  return {
    covered: original[first].line === lastLine
      ? `转写内容和原文第 ${lastLine + 1} 句有对应。`
      : `转写内容从原文第 ${original[first].line + 1} 句读到了第 ${lastLine + 1} 句附近。`,
    improvements,
    practiceLines: [...practice].sort((a, b) => a - b).map((line) => sentences[line]).filter(Boolean),
  };
}
