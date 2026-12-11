import { createHash } from "node:crypto";
import { readdir, stat, writeFile, mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { isExamArchiveFile } from "../lib/exam-material-policy.mjs";

const workspace = path.resolve(process.cwd(), "..");
const roots = [
  { exam: "CET-4", path: path.join(workspace, "四级") },
  { exam: "CET-6", path: path.join(workspace, "六级") },
];
const allowedExtensions = new Set([".pdf", ".doc", ".docx", ".rtf", ".mp3", ".wav", ".m4a", ".lrc", ".jpg", ".jpeg", ".png", ".webp", ".zip", ".rar", ".7z", ".xls", ".xlsx", ".pptx", ".txt"]);
const practiceDocumentFormats = new Set(["PDF", "DOC", "DOCX", "RTF", "JPG", "JPEG", "PNG", "WEBP", "LRC"]);
const answerDocumentFormats = new Set(["PDF", "DOC", "DOCX", "RTF"]);
let materialIdByPath = new Map();
let originalAnswerIds = new Set();
try {
  const materialCatalog = JSON.parse(await readFile(path.join(process.cwd(), "public", "data", "materials.json"), "utf8"));
  materialIdByPath = new Map(materialCatalog.items.map((item) => [item.relativePath, item.id]));
  originalAnswerIds = new Set(materialCatalog.items.filter((item) => item.originalAnswer === true).map((item) => item.id));
} catch {
  // The local source catalog can still be generated before the material index exists.
}
const sectionRules = [
  ["listening", /听力|audio|listen/i],
  ["cloze", /选词填空|完形填空|完形|cloze/i],
  ["matching", /长篇阅读|段落匹配|匹配|matching/i],
  ["reading", /仔细阅读|阅读理解|阅读|reading/i],
  ["translation", /翻译|translation/i],
  ["writing", /写作|作文|writing|essay/i],
];
const allSections = ["listening", "cloze", "matching", "reading", "translation", "writing"];

async function walk(directory, output = []) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const absolutePath = path.join(directory, entry.name);
    if (entry.isDirectory()) await walk(absolutePath, output);
    else if (allowedExtensions.has(path.extname(entry.name).toLowerCase())) output.push(absolutePath);
  }
  return output;
}

function parseYear(value) {
  const match = value.match(/(?:19|20)\d{2}/);
  return match ? Number(match[0]) : null;
}

function parseMonth(value) {
  const numericMonth = value.match(/(?:19|20)\d{2}[.\u5e74_/-]?(12|0?[13679])(?:\u6708)?(?=\D|$)/);
  if (numericMonth) return Number(numericMonth[1]);
  const match = value.match(/(?:19|20)\d{2}[.年/_-]?(0?3|0?6|0?9|12)(?:月)?/);
  return match ? Number(match[1]) : null;
}

function parseSetNumber(value) {
  const chinese = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6 };
  const named = value.match(/第\s*([一二三四五六1-6])\s*套/);
  if (named) return Number(named[1]) || chinese[named[1]] || null;
  const bracketed = value.match(/[（(]([一二三四五六1-6])[）)]/);
  if (bracketed) return Number(bracketed[1]) || chinese[bracketed[1]] || null;
  const suffixed = /全\s*[一二三四五六1-6]\s*套$/.test(value) ? null : value.match(/([一二三四五六1-6])\s*套$/);
  if (suffixed) return Number(suffixed[1]) || chinese[suffixed[1]] || null;
  const audioSuffix = value.match(/(?:听力|音频)[-_\s]*([一二三四五六1-6])$/);
  return audioSuffix ? Number(audioSuffix[1]) || chinese[audioSuffix[1]] || null : null;
}

function parseNearest(parser, filename, relativePath) {
  const fromFilename = parser(filename);
  if (fromFilename !== null) return fromFilename;
  const segments = relativePath.split("/").reverse();
  for (const segment of segments) {
    const parsed = parser(segment);
    if (parsed !== null) return parsed;
  }
  return null;
}

function classifyRole(filename, relativePath, extension) {
  if ([".mp3", ".wav", ".m4a"].includes(extension)) return "audio";
  if (/答案|解析|详解|速查|参考译文|范文/.test(filename)) return "answer";
  if (/真题|模拟|押题|预测|练习|专项|试卷|题库|题/.test(filename)) return "question";
  if (/答案|解析|详解|速查|参考译文|范文/.test(relativePath)) return "answer";
  if (/真题|模拟|押题|预测|练习|专项|试卷|题库|题/.test(relativePath)) return "question";
  if (sectionRules.some(([, pattern]) => pattern.test(relativePath)) && practiceDocumentFormats.has(extension.slice(1).toUpperCase())) return "question";
  return "reference";
}

function classifySections(filename, relativePath, role, extension) {
  if (role === "audio") return ["listening"];
  if (extension === ".lrc") return ["listening"];
  if (/真题|模拟|押题|预测|试卷/.test(filename)) return allSections;
  const filenameMatches = sectionRules.filter(([, pattern]) => pattern.test(filename)).map(([section]) => section);
  if (filenameMatches.length) return [...new Set(filenameMatches)];
  const pathMatches = sectionRules.filter(([, pattern]) => pattern.test(relativePath)).map(([section]) => section);
  if (pathMatches.length) return [...new Set(pathMatches)];
  if (/真题|模拟|押题|预测|试卷/.test(relativePath)) return allSections;
  return [];
}

const allEntries = [];
const listeningNotes = [];
for (const root of roots) {
  for (const absolutePath of await walk(root.path)) {
    const relativePath = path.relative(workspace, absolutePath).replaceAll("\\", "/");
    const extension = path.extname(absolutePath).toLowerCase();
    const filename = path.basename(absolutePath, extension);
    if (!materialIdByPath.has(relativePath) || !isExamArchiveFile(relativePath)) {
      if (extension === ".txt" && /听力|音频/.test(filename)) {
        const info = await stat(absolutePath);
        if (info.size <= 32 * 1024) listeningNotes.push({
          exam: root.exam, title: filename, format: "TXT",
          year: parseNearest(parseYear, filename, relativePath),
          month: parseNearest(parseMonth, filename, relativePath),
          noteText: await readFile(absolutePath, "utf8"),
        });
      }
      continue;
    }
    const info = await stat(absolutePath);
    const role = classifyRole(filename, relativePath, extension);
    const sections = classifySections(filename, relativePath, role, extension);
    const id = `local-${createHash("sha1").update(relativePath).digest("hex").slice(0, 16)}`;
    const noteText = extension === ".txt" && info.size <= 32 * 1024 ? await readFile(absolutePath, "utf8").catch(() => "") : "";
    allEntries.push({
      id,
      exam: root.exam,
      title: filename,
      year: parseNearest(parseYear, filename, relativePath),
      month: parseNearest(parseMonth, filename, relativePath),
      setNumber: parseNearest(parseSetNumber, filename, relativePath),
      format: extension.slice(1).toUpperCase(),
      role,
      sections,
      sizeBytes: info.size,
      localUrl: `/__practice-source/${id}`,
      materialId: materialIdByPath.get(relativePath) ?? null,
      absolutePath,
      relativePath,
      noteText,
    });
  }
}

const deduped = [];
const seen = new Set();
for (const entry of allEntries.sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || a.title.localeCompare(b.title, "zh-CN"))) {
  const normalizedTitle = entry.title.replaceAll("[", "").replaceAll("]", "").replace(/[【】（）()\s_·.-]/g, "").toLowerCase();
  const key = `${entry.exam}|${entry.format}|${entry.sizeBytes}|${normalizedTitle}`;
  if (seen.has(key)) continue;
  seen.add(key);
  deduped.push(entry);
}

const publicCatalog = deduped.map((entry) => Object.fromEntries(Object.entries(entry).filter(([key]) => key !== "absolutePath" && key !== "noteText" && key !== "materialId")));
const localMap = Object.fromEntries(deduped.map((entry) => [entry.id, { path: entry.absolutePath, format: entry.format, title: entry.title }]));

function toBundleFile(entry) {
  return {
    id: entry.id,
    materialId: entry.materialId,
    title: entry.title,
    format: entry.format,
    sizeBytes: entry.sizeBytes,
    localUrl: entry.localUrl,
  };
}

function mentionedSets(title) {
  const sets = new Set();
  const values = { 一: 1, 二: 2, 三: 3 };
  const addSet = (value) => sets.add(Number(value) || values[value]);
  for (const match of title.matchAll(/第\s*([1-3一二三])(?:\s*[、,，/和及-]\s*([1-3一二三]))?\s*套/g)) {
    addSet(match[1]);
    if (match[2]) addSet(match[2]);
  }
  const compact = title.match(/第\s*([1-3])\s*[、,，]\s*([1-3])\s*套/);
  if (compact) { sets.add(Number(compact[1])); sets.add(Number(compact[2])); }
  for (const match of title.matchAll(/(?:卷|试卷)\s*[（(]?\s*([1-3一二三])\s*[）)]?/g)) addSet(match[1]);
  for (const match of title.matchAll(/真题\s*([1-3一二三])(?:\s*$|\s*[【（(])/g)) addSet(match[1]);
  const allCount = title.match(/全\s*([1-3])\s*套/);
  if (allCount) for (let setNumber = 1; setNumber <= Number(allCount[1]); setNumber += 1) sets.add(setNumber);
  const trailingAllCount = title.match(/([1-3])\s*套\s*(?:全|合订|汇总)/);
  if (trailingAllCount) for (let setNumber = 1; setNumber <= Number(trailingAllCount[1]); setNumber += 1) sets.add(setNumber);
  if (/全套/.test(title)) [1, 2, 3].forEach((setNumber) => sets.add(setNumber));
  return [...sets];
}

function hasMultipleTitleYears(title) {
  return new Set(title.match(/(?:19|20)\d{2}/g) ?? []).size > 1;
}

function dedupeSupplementalEntries(entries) {
  const formatPriority = { PDF: 0, DOCX: 1, DOC: 2, RTF: 3 };
  const selected = new Map();
  for (const entry of [...entries].sort((left, right) => (formatPriority[left.format] ?? 9) - (formatPriority[right.format] ?? 9))) {
    const key = entry.title.replace(/[【】（）()\s_·.-]/g, "").toLowerCase();
    if (!selected.has(key)) selected.set(key, entry);
  }
  return [...selected.values()];
}

function uniqueBundleFiles(files) {
  const seenIds = new Set();
  return files.filter((file) => {
    if (seenIds.has(file.id)) return false;
    seenIds.add(file.id);
    return true;
  });
}

function collectionFileTargets(file, availableSetNumbers) {
  const explicitSets = mentionedSets(file.title).filter((setNumber) => availableSetNumbers.includes(setNumber));
  if (explicitSets.length) return explicitSets;
  if (file.format === "TXT" || hasMultipleTitleYears(file.title) || /说明|提示|暂无|乱码|更新/.test(file.title)) return [];
  return availableSetNumbers;
}

function buildExamPaperBundles(exam) {
  const grouped = new Map();
  const realPaperEntries = deduped.filter((entry) => entry.exam === exam
    && entry.year >= 1990
    && entry.year <= 2026
    && [1, 3, 6, 7, 9, 12].includes(entry.month)
    && ["question", "answer", "audio"].includes(entry.role)
    && !entry.relativePath.includes("历年真题大全")
    && !/提示：这份年代过于久远/.test(entry.title)
    && !/模拟|押题|预测/.test(entry.title));

  for (const entry of realPaperEntries) {
    const setNumber = entry.setNumber && entry.setNumber <= 3 ? entry.setNumber : null;
    const key = `${entry.year}-${entry.month}-${setNumber ?? "collection"}`;
    const bundle = grouped.get(key) ?? {
      id: `${exam.toLowerCase()}-${key}`,
      exam,
      year: entry.year,
      month: entry.month,
      setNumber,
      label: setNumber ? `第${setNumber}套` : "合订资料",
      questionFiles: [],
      audioFiles: [],
      answerFiles: [],
    };
    const file = toBundleFile(entry);
    if (entry.role === "audio") bundle.audioFiles.push(file);
    else if (entry.role === "answer") bundle.answerFiles.push(file);
    else bundle.questionFiles.push(file);
    grouped.set(key, bundle);
  }

  const baseBundles = [...grouped.values()];
  for (const collection of baseBundles.filter((bundle) => bundle.setNumber === null)) {
    const explicitSetNumbers = [...new Set([...collection.questionFiles, ...collection.answerFiles].flatMap((file) => mentionedSets(file.title)))].sort();
    if (explicitSetNumbers.length < 2) continue;
    for (const setNumber of explicitSetNumbers) {
      if (baseBundles.some((bundle) => bundle.year === collection.year && bundle.month === collection.month && bundle.setNumber === setNumber)) continue;
      baseBundles.push({
        id: `${exam.toLowerCase()}-${collection.year}-${collection.month}-${setNumber}`,
        exam,
        year: collection.year,
        month: collection.month,
        setNumber,
        label: `第${setNumber}套`,
        questionFiles: [],
        audioFiles: [],
        answerFiles: [],
      });
    }
  }

  for (const bundle of baseBundles.filter((item) => item.setNumber !== null)) {
    const collection = baseBundles.find((item) => item.year === bundle.year && item.month === bundle.month && item.setNumber === null);
    if (!collection) continue;
    const availableSetNumbers = baseBundles
      .filter((item) => item.year === bundle.year && item.month === bundle.month && item.setNumber !== null)
      .map((item) => item.setNumber);
    const inheritedQuestions = collection.questionFiles.flatMap((file) => {
      const targets = collectionFileTargets(file, availableSetNumbers);
      return targets.includes(bundle.setNumber) ? [{ ...file, combined: targets.length > 1 }] : [];
    });
    const inheritedAnswers = collection.answerFiles.flatMap((file) => {
      const targets = collectionFileTargets(file, availableSetNumbers);
      return targets.includes(bundle.setNumber) ? [{ ...file, supplemental: true, combined: targets.length > 1 }] : [];
    });
    bundle.questionFiles = uniqueBundleFiles([...bundle.questionFiles, ...inheritedQuestions]);
    bundle.collectionAnswerFiles = uniqueBundleFiles(inheritedAnswers);
  }

  const bySessionAndSet = new Map(baseBundles.map((bundle) => [`${bundle.year}-${bundle.month}-${bundle.setNumber ?? "collection"}`, bundle]));

  function listeningInfo(bundle) {
    const sessionBundles = baseBundles.filter((item) => item.year === bundle.year && item.month === bundle.month);
    const sessionAudioFiles = uniqueBundleFiles(sessionBundles.flatMap((item) => item.audioFiles.map((file) => ({
      ...file,
      ...(item.setNumber === null ? {} : { sourceSetNumber: item.setNumber }),
    }))));
    const sessionSetNumbers = [...new Set(sessionBundles
      .filter((item) => item.setNumber !== null && item.audioFiles.length)
      .map((item) => item.setNumber))].sort();

    if (bundle.setNumber === null) {
      if (!sessionAudioFiles.length) {
        return { listeningStatus: "missing", listeningLabel: "音频补充中", listeningNote: "当前资料库尚未收录本场听力音频，已明确标记为缺失并进入补充清单", sharedFromSets: [], sharedAudioFiles: [] };
      }
      return {
        listeningStatus: "session",
        listeningLabel: `本场 ${sessionAudioFiles.length} 个音频`,
        listeningNote: "合订资料入口已汇总本场全部可用听力音频，可按套次直接播放",
        sharedFromSets: sessionSetNumbers,
        sharedAudioFiles: sessionAudioFiles,
      };
    }
    if (bundle.audioFiles.length) {
      return { listeningStatus: "independent", listeningLabel: "独立听力", listeningNote: "本套有独立听力音频", sharedFromSets: [], sharedAudioFiles: [] };
    }
    if (bundle.year === 2026) {
      const isJuneThirdSet = bundle.month === 6 && bundle.setNumber === 3;
      if (isJuneThirdSet && exam === "CET-6") {
        // Both independent listening indexes map the June 2026 CET-6 third paper to Set 1.
        const sharedAudioFiles = sessionAudioFiles.filter((file) => file.sourceSetNumber === 1);
        if (sharedAudioFiles.length) {
          return {
            listeningStatus: "shared",
            listeningLabel: "共用第1套",
            listeningNote: "本套共用第 1 套听力。练习时请留意题目和选项顺序。",
            sharedFromSets: [1],
            sharedAudioFiles,
          };
        }
      }
      return {
        listeningStatus: "missing",
        listeningLabel: "音频待补充",
        listeningNote: isJuneThirdSet
          ? "本场只有两套听力，第 3 套与同场其他套卷共用录音。对应音频待补充。"
          : "本套录音待补充。",
        sharedFromSets: [],
        sharedAudioFiles: [],
      };
    }
    const oppositeExamPattern = exam === "CET-4" ? /六级|CET\s*-?\s*6/i : /四级|CET\s*-?\s*4/i;
    const sessionNotes = listeningNotes.filter((entry) => entry.exam === exam
      && entry.year === bundle.year
      && entry.month === bundle.month
      && !oppositeExamPattern.test(entry.title)
      && (entry.format === "TXT" || /听力|音频/.test(entry.title)));
    const evidence = sessionNotes.map((entry) => `${entry.title}\n${entry.noteText}`).join("\n");
    let sharedFromSets = [];
    let listeningNote = "当前资料中没有找到独立音频，也没有足够说明判断共用关系";
    if (/三套(?:题目|试题|真题)?.{0,16}共用一套听力/s.test(evidence)) {
      sharedFromSets = bundle.setNumber === 1 ? [] : [1];
      listeningNote = "资料说明：本场三套试卷共用一套听力";
    } else if (bundle.setNumber === 3 && /(?:第\s*3\s*套|第三套).{0,45}(?:第\s*2\s*套|第二套).{0,30}(?:相同|一致)/s.test(evidence)) {
      sharedFromSets = [2];
      listeningNote = "资料说明：第三套与第二套听力相同，选项顺序可能不同";
    } else if (bundle.setNumber === 3 && (/第\s*3\s*套听力与第\s*2\s*或第\s*1\s*套/s.test(evidence)
      || /(?:仅有|只有|音频是)\s*2\s*套听力/s.test(evidence)
      || /(?:第三套|第\s*3\s*套).{0,35}(?:前面两套|第\s*1\s*套或第\s*2\s*套).{0,20}共用/s.test(evidence))) {
      sharedFromSets = [1, 2];
      listeningNote = "资料说明：本场只有两套听力，第三套与同场第一套或第二套共用，以卷面提示为准";
    }

    let sharedAudioFiles = sharedFromSets.flatMap((setNumber) => {
      const source = bySessionAndSet.get(`${bundle.year}-${bundle.month}-${setNumber}`);
      return (source?.audioFiles ?? []).map((file) => ({ ...file, sourceSetNumber: setNumber }));
    });
    if (!sharedFromSets.length || !sharedAudioFiles.length) {
      if (!sessionAudioFiles.length) {
        return { listeningStatus: "missing", listeningLabel: "音频补充中", listeningNote: "当前资料库尚未收录本场听力音频，已明确标记为缺失并进入补充清单", sharedFromSets: [], sharedAudioFiles: [] };
      }
      sharedAudioFiles = sessionAudioFiles;
      const listeningLabel = sessionAudioFiles.length === 1 ? "本场音频已收录" : `本场 ${sessionAudioFiles.length} 个音频`;
      listeningNote = sessionSetNumbers.length
        ? `本场已收录第${sessionSetNumbers.join("、")}套听力；当前套卷按卷面提示选用对应音频`
        : "本场资料提供通用听力音频，适用于本场套卷，播放时以卷面题目顺序为准";
      return { listeningStatus: "session", listeningLabel, listeningNote, sharedFromSets: sessionSetNumbers, sharedAudioFiles };
    }
    const listeningLabel = sharedFromSets.length === 1 ? `共用第${sharedFromSets[0]}套` : "共用第1/2套";
    return { listeningStatus: "shared", listeningLabel, listeningNote, sharedFromSets, sharedAudioFiles };
  }

  function answerInfo(bundle) {
    const collectionAnswerFiles = bundle.collectionAnswerFiles ?? [];
    if (bundle.answerFiles.length) {
      return {
        answerStatus: "complete",
        answerLabel: collectionAnswerFiles.length ? `${bundle.answerFiles.length} 个完整解析 · ${collectionAnswerFiles.length} 个合订资料` : `${bundle.answerFiles.length} 个完整解析`,
        answerNote: collectionAnswerFiles.length ? "已找到本套解析，并同时保留覆盖本套的合订解析" : "已在真题主目录中找到配套解析",
        supplementalAnswerFiles: collectionAnswerFiles,
      };
    }
    const existingIds = new Set([...bundle.answerFiles, ...collectionAnswerFiles].map((file) => file.id));
    const candidates = dedupeSupplementalEntries(deduped.filter((entry) => {
      if (entry.exam !== exam || entry.year !== bundle.year || entry.month !== bundle.month || entry.role !== "answer" || !answerDocumentFormats.has(entry.format) || existingIds.has(entry.id)) return false;
      if (hasMultipleTitleYears(entry.title)) return false;
      if (bundle.setNumber === null) return true;
      const sets = mentionedSets(entry.title);
      if (entry.setNumber === bundle.setNumber || sets.includes(bundle.setNumber)) return true;
      return entry.setNumber === null && sets.length === 0 && /全\s*[1-3]\s*套|全套|合订|汇总/.test(entry.title);
    })).slice(0, 18);
    const supplementalAnswerFiles = uniqueBundleFiles([
      ...collectionAnswerFiles,
      ...candidates.map((entry) => ({ ...toBundleFile(entry), supplemental: true })),
    ]);
    if (supplementalAnswerFiles.length) {
      return {
        answerStatus: "supplemental",
        answerLabel: `${supplementalAnswerFiles.length} 个专项/合订解析`,
        answerNote: collectionAnswerFiles.length ? "主目录未找到单独解析，已把覆盖本套的合订解析和同场专项资源补充进来" : "主目录未找到单独解析，但已从同年份、同月份、同套次的专项资源中补齐可用解析",
        supplementalAnswerFiles,
      };
    }
    return { answerStatus: "missing", answerLabel: "暂未找到解析", answerNote: "全部相关资源文件夹均未匹配到可确认的解析文件", supplementalAnswerFiles: [] };
  }

  return baseBundles
    .map((bundle) => {
      const listening = listeningInfo(bundle);
      const answer = answerInfo(bundle);
      const { collectionAnswerFiles: _collectionAnswerFiles, ...publicBundle } = bundle;
      void _collectionAnswerFiles;
      const relatedAudioFiles = uniqueBundleFiles([...bundle.audioFiles, ...listening.sharedAudioFiles]);
      return {
        ...publicBundle,
        ...listening,
        ...answer,
        fileCount: bundle.questionFiles.length + relatedAudioFiles.length + bundle.answerFiles.length + answer.supplementalAnswerFiles.length,
        completeness: Number(bundle.questionFiles.length > 0) + Number(listening.listeningStatus !== "missing"),
      };
    })
    .filter((bundle) => bundle.fileCount > 0)
    .sort((a, b) => b.year - a.year || b.month - a.month || (a.setNumber ?? 99) - (b.setNumber ?? 99));
}
const summary = {
  generatedAt: new Date().toISOString(),
  discovered: allEntries.length,
  unique: deduped.length,
  byExam: Object.fromEntries(roots.map((root) => [root.exam, deduped.filter((entry) => entry.exam === root.exam).length])),
  bySection: Object.fromEntries(allSections.map((section) => [section, deduped.filter((entry) => entry.sections.includes(section)).length])),
  byFormat: Object.fromEntries([...new Set(deduped.map((entry) => entry.format))].sort().map((format) => [format, deduped.filter((entry) => entry.format === format).length])),
};

await mkdir(path.join(process.cwd(), "generated"), { recursive: true });
await mkdir(path.join(process.cwd(), "public"), { recursive: true });
const shardDirectory = path.join(process.cwd(), "public", "practice-source-catalog");
await mkdir(shardDirectory, { recursive: true });
const bundleDirectory = path.join(process.cwd(), "public", "exam-paper-bundles");
await mkdir(bundleDirectory, { recursive: true });
await writeFile(path.join(process.cwd(), "public", "practice-source-catalog.json"), JSON.stringify({ summary, sources: publicCatalog }), "utf8");
const coverageByExam = {};
for (const root of roots) {
  const bundleFile = path.join(bundleDirectory, `${root.exam.toLowerCase()}.json`);
  const previous = await readFile(bundleFile, "utf8").catch((error) => {
    if (error.code !== "ENOENT") throw error;
    return '{"bundles":[]}';
  });
  const previousById = new Map(JSON.parse(previous).bundles.map((bundle) => [bundle.id, bundle]));
  const bundles = buildExamPaperBundles(root.exam).map((bundle) => {
    // Original answers keep the archived set mapping and stay outside the practice source catalog.
    const archived = previousById.get(bundle.id);
    if (!archived) return bundle;
    const answerFiles = archived.answerFiles.filter((file) => originalAnswerIds.has(file.materialId));
    const supplementalAnswerFiles = archived.supplementalAnswerFiles.filter((file) => originalAnswerIds.has(file.materialId));
    const answerCount = answerFiles.length + supplementalAnswerFiles.length;
    if (answerCount === 0) return bundle;
    const allRetained = answerCount === archived.answerFiles.length + archived.supplementalAnswerFiles.length;
    return {
      ...bundle,
      answerFiles,
      supplementalAnswerFiles,
      answerStatus: answerFiles.length ? "complete" : "supplemental",
      answerLabel: allRetained ? archived.answerLabel : `${answerCount} 个原版解析`,
      answerNote: allRetained ? archived.answerNote : "已收录的原版解析。",
      fileCount: bundle.fileCount - bundle.answerFiles.length - bundle.supplementalAnswerFiles.length + answerCount,
    };
  });
  const years = [...new Set(bundles.map((bundle) => bundle.year))].sort((a, b) => b - a);
  const bundleSummary = {
    generatedAt: summary.generatedAt,
    exam: root.exam,
    bundleCount: bundles.length,
    completeBundleCount: bundles.filter((bundle) => bundle.completeness === 2).length,
    supplementedAnswerBundleCount: bundles.filter((bundle) => bundle.answerStatus === "supplemental").length,
    missingAnswerBundleCount: bundles.filter((bundle) => bundle.answerStatus === "missing").length,
    fileCount: bundles.reduce((total, bundle) => total + bundle.fileCount, 0),
    availableYears: years,
    range: years.length ? { from: Math.min(...years), to: Math.max(...years) } : null,
  };
  coverageByExam[root.exam] = { bundles: bundleSummary, practice: {} };
  await writeFile(bundleFile, JSON.stringify({ summary: bundleSummary, bundles }), "utf8");
  const compactBundles = bundles.map((bundle) => ({
    id: bundle.id,
    exam: bundle.exam,
    year: bundle.year,
    month: bundle.month,
    setNumber: bundle.setNumber,
    label: bundle.label,
    answerStatus: bundle.answerStatus,
    answerLabel: bundle.answerLabel,
    fileCount: bundle.fileCount,
    completeness: bundle.completeness,
    listeningStatus: bundle.listeningStatus,
    listeningLabel: bundle.listeningLabel,
    questionFileCount: bundle.questionFiles.length,
    audioFileCount: bundle.audioFiles.length,
    hasCombinedQuestion: bundle.questionFiles.some((file) => file.combined),
  }));
  await writeFile(path.join(bundleDirectory, `${root.exam.toLowerCase()}-summary.json`), JSON.stringify({ summary: bundleSummary, bundles: compactBundles }), "utf8");
  for (const section of allSections) {
    const sources = deduped
      .filter((entry) => entry.exam === root.exam
        && entry.sections.includes(section)
        && (((entry.role === "question" || entry.role === "reference") && practiceDocumentFormats.has(entry.format)) || (entry.role === "answer" && answerDocumentFormats.has(entry.format)) || entry.role === "audio"))
      .map((entry) => ({
        id: entry.id,
        exam: entry.exam,
        title: entry.title,
        year: entry.year,
        month: entry.month,
        setNumber: entry.setNumber,
        format: entry.format,
        role: entry.role,
        sections: [section],
        sizeBytes: entry.sizeBytes,
        localUrl: entry.localUrl,
      }));
    const sectionSummary = {
      exam: root.exam,
      section,
      count: sources.length,
      questionSources: sources.filter((source) => source.role === "question" || source.role === "reference").length,
      answerSources: sources.filter((source) => source.role === "answer").length,
      audioSources: sources.filter((source) => source.role === "audio").length,
      formats: Object.fromEntries([...new Set(sources.map((source) => source.format))].sort().map((format) => [format, sources.filter((source) => source.format === format).length])),
    };
    coverageByExam[root.exam].practice[section] = sectionSummary;
    await writeFile(path.join(shardDirectory, `${root.exam.toLowerCase()}-${section}.json`), JSON.stringify({ summary: sectionSummary, sources }), "utf8");
  }
}
await writeFile(path.join(process.cwd(), "generated", "practice-source-local-map.json"), JSON.stringify(localMap), "utf8");
await writeFile(path.join(process.cwd(), "public", "data", "resource-coverage-audit.json"), JSON.stringify({ generatedAt: summary.generatedAt, discovered: summary.discovered, unique: summary.unique, byFormat: summary.byFormat, exams: coverageByExam }, null, 2), "utf8");
console.log(JSON.stringify(summary, null, 2));
