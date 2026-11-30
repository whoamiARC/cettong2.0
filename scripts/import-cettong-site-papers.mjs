import { mkdir, readFile, rename, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

const siteOrigin = "https://www.cettong.cn";
const websiteRoot = process.cwd();
const workspaceRoot = path.resolve(websiteRoot, "..");
const auditOnly = process.argv.includes("--audit-only");
const examConfig = {
  cet4: { exam: "CET-4", level: "四级", folder: "四级" },
  cet6: { exam: "CET-6", level: "六级", folder: "六级" },
};
const componentConfig = {
  questionFiles: { asset: "test.pdf", label: "真题", extension: "pdf" },
  answerFiles: { asset: "answer.pdf", label: "答案解析", extension: "pdf" },
  audioFiles: { asset: "listening.mp3", label: "听力", extension: "mp3" },
};

async function readBundleCatalog(examKey) {
  const filename = examKey === "cet4" ? "cet-4.json" : "cet-6.json";
  return JSON.parse(await readFile(path.join(websiteRoot, "public", "exam-paper-bundles", filename), "utf8"));
}

function sitePaperPages(sitemap) {
  return [...sitemap.matchAll(/<loc>(https:\/\/www\.cettong\.cn\/library\/(cet4|cet6)\/(\d{4})_(\d{2})_([^<]+))<\/loc>/g)]
    .map((match) => ({
      pageUrl: match[1],
      examKey: match[2],
      year: Number(match[3]),
      month: Number(match[4]),
      sets: match[5].split("-").map(Number),
    }));
}

function hasLocalComponent(catalog, page, setNumber, component) {
  const bundle = catalog.bundles.find((item) => item.year === page.year && item.month === page.month && item.setNumber === setNumber);
  return Boolean(bundle?.[component]?.length);
}

async function remoteAssetExists(url) {
  try {
    const response = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(12_000), headers: { "user-agent": "CETTong-owned-content-import/1.0" } });
    return response.ok && Number(response.headers.get("content-length") ?? 0) > 0;
  } catch {
    return false;
  }
}

function validateAsset(buffer, component, contentType) {
  if (buffer.length < 1024) throw new Error("下载内容过小，疑似无效文件");
  if (component !== "audioFiles" && buffer.subarray(0, 4).toString("ascii") !== "%PDF") throw new Error("下载内容不是有效 PDF");
  if (component === "audioFiles" && !/audio|mpeg|octet-stream/i.test(contentType ?? "")) throw new Error(`听力文件类型异常：${contentType ?? "unknown"}`);
}

async function downloadAsset(url) {
  let lastError;
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(45_000), headers: { "user-agent": "CETTong-owned-content-import/1.0" } });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return { buffer: Buffer.from(await response.arrayBuffer()), contentType: response.headers.get("content-type") };
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

async function writeIfMissing(targetPath, buffer) {
  try {
    const existing = await stat(targetPath);
    if (existing.size === buffer.length) return "existing";
  } catch { /* target does not exist yet */ }
  await mkdir(path.dirname(targetPath), { recursive: true });
  const temporaryPath = `${targetPath}.download`;
  await writeFile(temporaryPath, buffer);
  try {
    await rename(temporaryPath, targetPath);
  } catch (error) {
    await unlink(temporaryPath).catch(() => undefined);
    throw error;
  }
  return "downloaded";
}

function importTarget(page, componentKey, setNumber) {
  const exam = examConfig[page.examKey];
  const component = componentConfig[componentKey];
  const directory = path.join(workspaceRoot, exam.folder, "【02】CET通官网补全", `${page.year}年${String(page.month).padStart(2, "0")}月${page.examKey.toUpperCase()}`);
  const filename = `${page.year}年${page.month}月英语${exam.level}${component.label}第${setNumber}套-官网补全.${component.extension}`;
  return path.join(directory, filename);
}

const [sitemapResponse, cet4Catalog, cet6Catalog] = await Promise.all([
  fetch(`${siteOrigin}/sitemap.xml`, { headers: { "user-agent": "CETTong-owned-content-import/1.0" } }),
  readBundleCatalog("cet4"),
  readBundleCatalog("cet6"),
]);
if (!sitemapResponse.ok) throw new Error(`CET通站点地图读取失败：${sitemapResponse.status}`);
const pages = sitePaperPages(await sitemapResponse.text());
const catalogs = { cet4: cet4Catalog, cet6: cet6Catalog };
const candidateChecks = [];

for (const page of pages) {
  for (const [component, config] of Object.entries(componentConfig)) {
    const missingSets = page.sets.filter((setNumber) => !hasLocalComponent(catalogs[page.examKey], page, setNumber, component));
    if (!missingSets.length) continue;
    const assetUrl = `${page.pageUrl}/${config.asset}`;
    candidateChecks.push({ ...page, component, missingSets, assetUrl });
  }
}

let checkCursor = 0;
const candidates = [];
async function checkWorker() {
  while (checkCursor < candidateChecks.length) {
    const candidate = candidateChecks[checkCursor++];
    if (await remoteAssetExists(candidate.assetUrl)) candidates.push(candidate);
  }
}
if (!auditOnly) await Promise.all(Array.from({ length: 12 }, () => checkWorker()));

let cursor = 0;
const imported = [];
const failures = [];
async function importWorker() {
  while (cursor < candidates.length) {
    const candidate = candidates[cursor++];
    const exam = examConfig[candidate.examKey];
    try {
      const { buffer, contentType } = await downloadAsset(candidate.assetUrl);
      validateAsset(buffer, candidate.component, contentType);
      for (const setNumber of candidate.missingSets) {
        const targetPath = importTarget(candidate, candidate.component, setNumber);
        const status = await writeIfMissing(targetPath, buffer);
        imported.push({
          exam: exam.exam,
          year: candidate.year,
          month: candidate.month,
          setNumber,
          component: candidate.component,
          sourcePage: candidate.pageUrl,
          sourceUrl: candidate.assetUrl,
          target: path.relative(workspaceRoot, targetPath).replaceAll("\\", "/"),
          bytes: buffer.length,
          status,
        });
      }
    } catch (error) {
      failures.push({ sourceUrl: candidate.assetUrl, message: error instanceof Error ? error.message : String(error) });
    }
  }
}

if (!auditOnly) await Promise.all(Array.from({ length: 6 }, () => importWorker()));
let previousAudit = { imported: [] };
try { previousAudit = JSON.parse(await readFile(path.join(websiteRoot, "public", "data", "cettong-site-import-audit.json"), "utf8")); } catch { /* first import */ }
const existingImported = [];
for (const page of pages) {
  for (const component of Object.keys(componentConfig)) {
    for (const setNumber of page.sets) {
      const targetPath = importTarget(page, component, setNumber);
      try {
        const file = await stat(targetPath);
        if (!file.size) continue;
        existingImported.push({
          exam: examConfig[page.examKey].exam,
          year: page.year,
          month: page.month,
          setNumber,
          component,
          sourcePage: page.pageUrl,
          sourceUrl: `${page.pageUrl}/${componentConfig[component].asset}`,
          target: path.relative(workspaceRoot, targetPath).replaceAll("\\", "/"),
          bytes: file.size,
          status: "imported",
        });
      } catch { /* this website asset was not needed or could not be downloaded */ }
    }
  }
}
const cumulativeImported = [...new Map(existingImported.map((item) => [item.target, item])).values()];
const auditFailures = auditOnly ? (previousAudit.failures ?? []) : failures;
const audit = {
  generatedAt: new Date().toISOString(),
  source: siteOrigin,
  sitemapPages: pages.length,
  candidateAssets: auditOnly ? (previousAudit.candidateAssets ?? 0) : candidates.length,
  importedFiles: cumulativeImported.length,
  downloadedBytes: cumulativeImported.reduce((total, item) => total + item.bytes, 0),
  imported: cumulativeImported.sort((a, b) => a.exam.localeCompare(b.exam) || b.year - a.year || b.month - a.month || a.setNumber - b.setNumber || a.component.localeCompare(b.component)),
  failures: auditFailures,
};
await mkdir(path.join(websiteRoot, "public", "data"), { recursive: true });
await writeFile(path.join(websiteRoot, "public", "data", "cettong-site-import-audit.json"), JSON.stringify(audit, null, 2), "utf8");
console.log(JSON.stringify({ sitemapPages: audit.sitemapPages, candidateAssets: audit.candidateAssets, importedFiles: audit.importedFiles, downloadedBytes: audit.downloadedBytes, failures: auditFailures.length }, null, 2));
process.exit(auditOnly || !auditFailures.length ? 0 : 1);
