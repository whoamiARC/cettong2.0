import { promises as fs } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { isExamArchiveFile, summarizeExamMaterials } from "../lib/exam-material-policy.mjs";

const projectRoot = process.cwd();
const sourceRoot = path.resolve(projectRoot, "..");
const outputPath = path.join(projectRoot, "public", "data", "materials.json");
const allowedRoots = new Set(["四级", "六级"]);
const previous = JSON.parse(await fs.readFile(outputPath, "utf8").catch((error) => {
  if (error.code === "ENOENT") return '{"items":[]}';
  throw error;
}));
const originalAnswers = new Set(previous.items.filter((item) => item.originalAnswer === true).map((item) => item.relativePath));
const existingIds = new Map(previous.items.map((item) => [item.relativePath, item.id]));

function getFormat(extension) {
  if (extension === ".pdf") return "PDF";
  if ([".mp3", ".wav", ".m4a"].includes(extension)) return "音频";
  if ([".doc", ".docx"].includes(extension)) return "Word";
  if ([".xls", ".xlsx", ".csv"].includes(extension)) return "表格";
  if ([".png", ".jpg", ".jpeg", ".webp"].includes(extension)) return "图片";
  return "其他";
}

function getYear(relativePath) {
  const values = [...relativePath.matchAll(/20\d{2}/g)].map((match) => Number(match[0]));
  return values.length ? Math.max(...values) : null;
}

async function walk(directory, exam, items) {
  const entries = await fs.readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    const absolutePath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      await walk(absolutePath, exam, items);
      continue;
    }
    if (!entry.isFile()) continue;
    const relativePath = path.relative(sourceRoot, absolutePath).replaceAll("\\", "/");
    const originalAnswer = originalAnswers.has(relativePath);
    if (!originalAnswer && !isExamArchiveFile(relativePath)) continue;
    const stat = await fs.stat(absolutePath);
    const extension = path.extname(entry.name).toLowerCase();
    items.push({
      id: existingIds.get(relativePath) ?? `${exam.toLowerCase()}-${createHash("sha256").update(relativePath).digest("hex").slice(0, 16)}`,
      exam,
      category: "真题",
      ...(originalAnswer ? { originalAnswer } : {}),
      format: getFormat(extension),
      year: getYear(relativePath),
      title: path.basename(entry.name, extension),
      relativePath,
      size: stat.size,
    });
  }
}

const items = [];
for (const entry of await fs.readdir(sourceRoot, { withFileTypes: true })) {
  if (!entry.isDirectory() || !allowedRoots.has(entry.name)) continue;
  await walk(path.join(sourceRoot, entry.name), entry.name === "四级" ? "CET-4" : "CET-6", items);
}

items.sort((a, b) => {
  if ((b.year ?? 0) !== (a.year ?? 0)) return (b.year ?? 0) - (a.year ?? 0);
  return a.title.localeCompare(b.title, "zh-CN");
});

const payload = summarizeExamMaterials(items, new Date().toISOString());

await fs.mkdir(path.dirname(outputPath), { recursive: true });
await fs.writeFile(outputPath, `${JSON.stringify(payload)}\n`, "utf8");
console.log(`Indexed ${items.length} files to ${outputPath}`);
