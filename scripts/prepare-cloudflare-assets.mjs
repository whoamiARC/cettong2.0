import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { approvedAiQuestions } from "../lib/approved-ai-practice.ts";

const audioDirectory = path.resolve(import.meta.dirname, "..", "dist", "client", "audio");
const wranglerConfigPath = path.resolve(import.meta.dirname, "..", "dist", "server", "wrangler.json");
const legacyPaperAudio = [
  "cet4-2024-06-set2.mp3",
  "cet4-2025-12-set1.mp3",
  "cet6-2025-12-set1.mp3",
];

await Promise.all(legacyPaperAudio.map(async (filename) => {
  await rm(path.join(audioDirectory, filename), { force: true });
}));

const practiceDirectory = path.resolve(import.meta.dirname, "..", "dist", "client", "practice-data");
const questions = JSON.stringify(approvedAiQuestions);
const revision = createHash("sha256").update(questions).digest("hex");
await mkdir(practiceDirectory, { recursive: true });
await Promise.all([
  writeFile(path.join(practiceDirectory, "bank.json"), `{"revision":"${revision}","questions":${questions}}`, "utf8"),
  writeFile(path.join(practiceDirectory, "revision.json"), JSON.stringify({ revision }), "utf8"),
]);

const wranglerConfig = JSON.parse(await readFile(wranglerConfigPath, "utf8"));
wranglerConfig.ai = { binding: "AI" };
await writeFile(wranglerConfigPath, `${JSON.stringify(wranglerConfig)}\n`, "utf8");

console.log("Cloudflare 构建已排除旧真题大音频，并启用边缘 AI 听力语音。");
