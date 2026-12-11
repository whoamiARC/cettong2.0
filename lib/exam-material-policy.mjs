const primaryFolders = new Set([
  "【01】四级真题+答案解析+听力音频",
  "【01】六级真题+答案解析+听力音频",
  "【02】CET通官网补全",
]);
const listeningFolders = new Set(["四级听力专项", "六级听力专项"]);
const excluded = /解析|详解|答案|模拟|预测|押题|模板|范文|词汇|汇编|试学|复刻|重录|讲解|精讲|字幕|使用说明|必背|录制中|仅供参考/;
const dated = /(?:19\d{2}|20\d{2}|\b\d{2})\s*[-_.年 ]\s*(?:0?[13679]|12)(?=\D|$)/;

export const retiredMaterialPaths = [
  ...["cettong-site-import-audit", "ingestion-status", "material-audit", "resource-coverage-audit", "vocabulary-audit"]
    .map((name) => `/data/${name}.json`),
  ...["cet4-mock-01", "cet4-predict-01", "cet6-mock-01", "cet6-predict-01"]
    .flatMap((name) => ["png", "webp"].map((extension) => `/previews/${name}.${extension}`)),
];

// A category of “真题” can also describe publisher notes or themed compilations.
export function isExamArchiveFile(relativePath) {
  const [level, folder, ...parts] = relativePath.replaceAll("\\", "/").split("/");
  if (!["四级", "六级"].includes(level) || !parts.length) return false;
  const title = parts.at(-1);
  const session = parts.slice(0, -1).join("/");
  if (excluded.test(title) || /历年真题大全/.test(session) || !(dated.test(title) || dated.test(session))) return false;
  if (/\.(mp3|wav|m4a)$/i.test(title)) {
    return (primaryFolders.has(folder) || listeningFolders.has(folder)) && /听力|音频|CET\s*-?\s*[46]/i.test(title);
  }
  return primaryFolders.has(folder) && /\.pdf$/i.test(title) && /真题|试卷|原卷|CET\s*-?\s*[46]/i.test(title);
}

export function summarizeExamMaterials(items, generatedAt) {
  const summary = { exams: {}, categories: {}, formats: {} };
  let bytes = 0;
  for (const item of items) {
    summary.exams[item.exam] = (summary.exams[item.exam] ?? 0) + 1;
    summary.categories[item.category] = (summary.categories[item.category] ?? 0) + 1;
    summary.formats[item.format] = (summary.formats[item.format] ?? 0) + 1;
    bytes += item.size;
  }
  return { generatedAt, total: items.length, totalSizeGB: Number((bytes / 1024 ** 3).toFixed(2)), summary, items };
}
