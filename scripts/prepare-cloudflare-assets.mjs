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

const clientDirectory = path.resolve(import.meta.dirname, "..", "dist", "client");
const internalReports = ["cettong-site-import-audit.json", "ingestion-status.json", "material-audit.json", "resource-coverage-audit.json", "vocabulary-audit.json"];
const withdrawnPreviewNames = ["cet4-mock-01", "cet4-predict-01", "cet6-mock-01", "cet6-predict-01"];
await Promise.all([
  ...internalReports.map((file) => rm(path.join(clientDirectory, "data", file), { force: true })),
  ...withdrawnPreviewNames.flatMap((name) => ["png", "webp"].map((extension) =>
    rm(path.join(clientDirectory, "previews", `${name}.${extension}`), { force: true })
  )),
]);
const practiceDirectory = path.join(clientDirectory, "practice-data");
const questions = JSON.stringify(approvedAiQuestions);
const revision = createHash("sha256").update(questions).digest("hex");
const bank = `{"revision":"${revision}","questions":${questions}}`;
const snapshots = path.join(practiceDirectory, "snapshots");
await mkdir(snapshots, { recursive: true });
await Promise.all([
  writeFile(path.join(practiceDirectory, "bank.json"), bank, "utf8"),
  writeFile(path.join(snapshots, `${revision}.json`), bank, "utf8"),
  writeFile(path.join(practiceDirectory, "revision.json"), JSON.stringify({ revision }), "utf8"),
]);

const papersDirectory = path.join(clientDirectory, "exam-paper-bundles");
const paperDetails = path.join(papersDirectory, "details");
await mkdir(paperDetails, { recursive: true });
for (const exam of ["cet-4", "cet-6"]) {
  const { bundles } = JSON.parse(await readFile(path.join(papersDirectory, `${exam}.json`), "utf8"));
  await Promise.all(bundles.map((bundle) => {
    if (!/^cet-[46]-[0-9a-z-]+$/.test(bundle.id)) throw new Error(`Invalid paper bundle ID: ${bundle.id}`);
    return writeFile(path.join(paperDetails, `${bundle.id}.json`), JSON.stringify(bundle));
  }));
}

const wranglerConfig = JSON.parse(await readFile(wranglerConfigPath, "utf8"));
wranglerConfig.ai = { binding: "AI" };
await writeFile(wranglerConfigPath, `${JSON.stringify(wranglerConfig)}\n`, "utf8");

console.log("Cloudflare 构建已排除旧真题大音频，并启用边缘 AI 听力语音。");
