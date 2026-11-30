import { access, stat, writeFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const sourceRoot = path.resolve(root, "..");
const catalog = JSON.parse(await (await import("node:fs/promises")).readFile(path.join(root, "public", "data", "materials.json"), "utf8"));
const missing = [];
const sizeMismatches = [];
let bytes = 0;
for (const item of catalog.items) {
  const source = path.join(sourceRoot, ...item.relativePath.split("/"));
  try {
    await access(source);
    const info = await stat(source);
    bytes += info.size;
    if (info.size !== item.size) sizeMismatches.push({ id: item.id, expected: item.size, actual: info.size, relativePath: item.relativePath });
  } catch {
    missing.push({ id: item.id, relativePath: item.relativePath });
  }
}
const result = { auditedAt: new Date().toISOString(), total: catalog.items.length, bytes, sizeGB: Number((bytes / 1024 ** 3).toFixed(2)), missing, sizeMismatches, complete: missing.length === 0 && sizeMismatches.length === 0 };
await writeFile(path.join(root, "public", "data", "material-audit.json"), JSON.stringify(result), "utf8");
console.log(JSON.stringify({ total: result.total, sizeGB: result.sizeGB, missing: missing.length, sizeMismatches: sizeMismatches.length, complete: result.complete }, null, 2));
if (!result.complete) process.exitCode = 1;
