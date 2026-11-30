import { promises as fs } from "node:fs";
import path from "node:path";

const projectRoot = process.cwd();
const sourceRoot = path.resolve(projectRoot, "..");
const outputPath = path.join(projectRoot, "public", "data", "materials.json");
const allowedRoots = new Set(["四级", "六级"]);

function getCategory(relativePath) {
  if (/真题/.test(relativePath)) return "真题";
  if (/模拟/.test(relativePath)) return "模拟卷";
  if (/押题|预测/.test(relativePath)) return "预测押题";
  if (/听力/.test(relativePath)) return "听力";
  if (/词汇|单词|默写/.test(relativePath)) return "词汇";
  if (/写作|作文/.test(relativePath)) return "写作";
  if (/翻译/.test(relativePath)) return "翻译";
  if (/选词填空/.test(relativePath)) return "选词填空";
  if (/仔细阅读/.test(relativePath)) return "仔细阅读";
  if (/长篇阅读/.test(relativePath)) return "长篇阅读";
  if (/阅读/.test(relativePath)) return "阅读";
  return "其他";
}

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
    const stat = await fs.stat(absolutePath);
    const relativePath = path.relative(sourceRoot, absolutePath).replaceAll("\\", "/");
    const extension = path.extname(entry.name).toLowerCase();
    items.push({
      id: `${exam.toLowerCase()}-${items.length + 1}`,
      exam,
      category: getCategory(relativePath),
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

const categoryCounts = {};
const formatCounts = {};
const examCounts = {};
let totalBytes = 0;
for (const item of items) {
  categoryCounts[item.category] = (categoryCounts[item.category] ?? 0) + 1;
  formatCounts[item.format] = (formatCounts[item.format] ?? 0) + 1;
  examCounts[item.exam] = (examCounts[item.exam] ?? 0) + 1;
  totalBytes += item.size;
}

const payload = {
  generatedAt: "2026-08-14",
  total: items.length,
  totalSizeGB: Number((totalBytes / 1024 / 1024 / 1024).toFixed(2)),
  summary: { exams: examCounts, categories: categoryCounts, formats: formatCounts },
  items,
};

await fs.mkdir(path.dirname(outputPath), { recursive: true });
await fs.writeFile(outputPath, `${JSON.stringify(payload)}\n`, "utf8");
console.log(`Indexed ${items.length} files to ${outputPath}`);
