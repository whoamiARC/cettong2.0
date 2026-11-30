import { createHash } from "node:crypto";
import manifest from "./content/material-pdf-first-pages.json";

type PreviewEntry = { pack: number; offset: number; length: number; sourceHash: string };
const entries: Partial<Record<string, PreviewEntry>> = manifest.entries;

export async function materialPdfFirstPage(request: Request, bucket: R2Bucket, id: string, sourcePath: string) {
  const missing = () => Response.json({ error: "该资料暂无首页预览" }, { status: 404 });
  const entry = Object.hasOwn(entries, id) ? entries[id] : undefined;
  if (!entry) return missing();
  const { pack, offset, length, sourceHash } = entry;
  const source = createHash("sha256").update(sourcePath.replaceAll("\\", "/")).digest("hex").slice(0, 16);
  if (source !== sourceHash) return missing();

  const key = manifest.packs[pack];
  const headers = {
    "Content-Type": "image/webp",
    "Content-Length": String(length),
    "Cache-Control": "private, max-age=900",
    "Vary": "Cookie",
    "X-Content-Type-Options": "nosniff",
  };
  if (request.method === "HEAD") {
    return await bucket.head(key) ? new Response(null, { headers }) : missing();
  }
  const object = await bucket.get(key, { range: { offset, length } });
  if (!object) return missing();
  return new Response(object.body, { headers });
}
