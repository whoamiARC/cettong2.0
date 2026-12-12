import { packPracticeBank } from "../lib/practice-snapshot.ts";
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { approvedAiQuestions } from "../lib/approved-ai-practice.ts";
import { isRetiredArchivePath } from "../lib/retired-archive.mjs";

const wranglerConfigPath = path.resolve(import.meta.dirname, "..", "dist", "server", "wrangler.json");
const clientDirectory = path.resolve(import.meta.dirname, "..", "dist", "client");
for (const entry of await readdir(clientDirectory)) {
  if (isRetiredArchivePath("/" + entry)) throw new Error("Remove retired archive from build: " + entry);
}
const practiceDirectory = path.join(clientDirectory, "practice-data");
const questions = JSON.stringify(approvedAiQuestions);
const revision = createHash("sha256").update(questions).digest("hex");
const bank = `{"revision":"${revision}","questions":${questions}}`;
const snapshots = path.join(practiceDirectory, "snapshots");
const compact = packPracticeBank(approvedAiQuestions, revision);
await mkdir(path.join(snapshots, compact.encoding), { recursive: true });
await Promise.all([
  writeFile(path.join(snapshots, compact.encoding, revision + ".json"), JSON.stringify(compact), "utf8"),
  writeFile(path.join(practiceDirectory, "bank.json"), bank, "utf8"),
  writeFile(path.join(snapshots, `${revision}.json`), bank, "utf8"),
  writeFile(path.join(practiceDirectory, "revision.json"), JSON.stringify({ revision }), "utf8"),
]);

const wranglerConfig = JSON.parse(await readFile(wranglerConfigPath, "utf8"));
wranglerConfig.ai = { binding: "AI" };
await writeFile(wranglerConfigPath, `${JSON.stringify(wranglerConfig)}\n`, "utf8");

console.log("原创练习题库已生成。");
