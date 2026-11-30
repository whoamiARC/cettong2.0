import { readFile, writeFile, access } from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";

const root = path.resolve(import.meta.dirname, "..");
const sourceRoot = path.resolve(root, "..");
const bucket = process.env.R2_BUCKET_NAME;
if (!bucket) throw new Error("请先设置 R2_BUCKET_NAME（部署后实际的 R2 bucket 名称）");
const catalog = JSON.parse(await readFile(path.join(root, "public", "data", "materials.json"), "utf8"));
const checkpointPath = path.join(root, ".upload-checkpoint.json");
let completed = new Set();
try { completed = new Set(JSON.parse(await readFile(checkpointPath, "utf8"))); } catch { completed = new Set(); }
const ext = (sourcePath) => path.extname(sourcePath).toLowerCase() || ".bin";
const wranglerCli = path.join(root, "node_modules", "wrangler", "bin", "wrangler.js");
let checkpointWrite = Promise.resolve();

function saveCheckpoint() {
  checkpointWrite = checkpointWrite.then(() => writeFile(checkpointPath, JSON.stringify([...completed]), "utf8"));
  return checkpointWrite;
}

const pause = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function putObject(target, file) {
  const maxAttempts = 6;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const exitCode = await new Promise((resolve) => {
      const child = spawn(process.execPath, [wranglerCli, "r2", "object", "put", target, "--file", file, "--remote"], { cwd: root, stdio: "inherit" });
      child.on("error", () => resolve(-1));
      child.on("exit", (code) => resolve(code ?? -1));
    });
    if (exitCode === 0) return;
    if (attempt === maxAttempts) throw new Error(`${target} 上传失败，已自动重试 ${maxAttempts} 次`);
    const waitMilliseconds = Math.min(15000, 1000 * (2 ** attempt));
    console.warn(`${target} 连接中断，${waitMilliseconds / 1000} 秒后进行第 ${attempt + 1} 次尝试。`);
    await pause(waitMilliseconds);
  }
}

async function upload(item) {
  if (completed.has(item.id)) return;
  const sourceFile = path.join(sourceRoot, ...item.relativePath.split("/"));
  const optimizedFile = path.join(root, "output", "pdf", `${item.id}${ext(item.relativePath)}`);
  let file = sourceFile;
  try {
    await access(optimizedFile);
    file = optimizedFile;
  } catch {
    file = sourceFile;
  }
  await access(file);
  const key = `materials/${item.id}${ext(item.relativePath)}`;
  await putObject(`${bucket}/${key}`, file);
  completed.add(item.id);
  await saveCheckpoint();
}

const queue = catalog.items.filter((item) => item.size > 0 && !completed.has(item.id));
const concurrency = Math.max(1, Math.min(6, Number(process.env.UPLOAD_CONCURRENCY) || 3));
let cursor = 0;
await Promise.all(Array.from({ length: concurrency }, async () => {
  while (cursor < queue.length) {
    const item = queue[cursor++];
    console.log(`[${cursor}/${queue.length}] ${item.relativePath}`);
    await upload(item);
  }
}));
console.log(`上传完成：${completed.size}/${catalog.items.length} 个文件。`);
