import { createHash } from "node:crypto";
import vinext from "vinext";
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";
const CETTONG_DATABASE_ID = process.env.CETTONG_D1_DATABASE_ID ?? "00000000-0000-0000-0000-000000000001";

// macOS Seatbelt blocks FSEvents, so Codex previews need polling for HMR.
const isCodexSeatbeltSandbox = process.env.CODEX_SANDBOX === "seatbelt";

function localPracticeSources(): Plugin {
  return {
    name: "cettong-local-practice-sources",
    configureServer(server) {
      const mapPath = path.resolve(process.cwd(), "generated/practice-source-local-map.json");
      if (!existsSync(mapPath)) return;
      const sources = JSON.parse(readFileSync(mapPath, "utf8")) as Record<string, { path: string; format: string; title: string }>;
      server.middlewares.use("/__practice-source", (request, response, next) => {
        const id = decodeURIComponent((request.url ?? "").split("?")[0].replace(/^\//, ""));
        const source = sources[id];
        if (!source || !existsSync(source.path)) { next(); return; }
        const file = statSync(source.path);
        const mimeTypes: Record<string, string> = { PDF: "application/pdf", MP3: "audio/mpeg", WAV: "audio/wav", M4A: "audio/mp4", LRC: "text/plain; charset=utf-8", JPG: "image/jpeg", JPEG: "image/jpeg", PNG: "image/png", WEBP: "image/webp", DOC: "application/msword", DOCX: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", RTF: "application/rtf", XLS: "application/vnd.ms-excel", XLSX: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ZIP: "application/zip", RAR: "application/vnd.rar", "7Z": "application/x-7z-compressed" };
        const range = request.headers.range?.match(/bytes=(\d+)-(\d*)/);
        response.setHeader("Accept-Ranges", "bytes");
        response.setHeader("Cache-Control", "public, max-age=86400");
        response.setHeader("Content-Type", mimeTypes[source.format] ?? "application/octet-stream");
        response.setHeader("Content-Disposition", `inline; filename*=UTF-8''${encodeURIComponent(source.title)}`);
        if (range) {
          const start = Math.min(Number(range[1]), Math.max(0, file.size - 1));
          const end = range[2] ? Math.min(Number(range[2]), file.size - 1) : file.size - 1;
          response.statusCode = 206;
          response.setHeader("Content-Range", `bytes ${start}-${end}/${file.size}`);
          response.setHeader("Content-Length", String(end - start + 1));
          createReadStream(source.path, { start, end }).pipe(response);
          return;
        }
        response.setHeader("Content-Length", String(file.size));
        createReadStream(source.path).pipe(response);
      });
    },
  };
}

const localBindingConfig = {
  name: process.env.CETTONG_WORKER_NAME ?? "cettong2",
  main: "./worker/index.ts",
  compatibility_flags: ["nodejs_compat"],
  vars: {
    OPENAI_TTS_MODEL: "gpt-4o-mini-tts",
    OPENAI_TTS_VOICE: "marin",
  },
  d1_databases: [{
    binding: "DB",
    database_name: process.env.CETTONG_D1_DATABASE_NAME ?? "cettong2-db",
    migrations_dir: path.resolve(import.meta.dirname, "drizzle"),
    database_id: CETTONG_DATABASE_ID,
  }],
  r2_buckets: [{
    binding: "FILES",
    bucket_name: process.env.CETTONG_R2_BUCKET ?? "cettong2-files",
  }],
};

export default defineConfig(async ({ command }) => {
  // Keep Wrangler and Miniflare state project-local. These are non-secret tool
  // settings; application environment belongs in ignored `.env*` files.
  process.env.WRANGLER_WRITE_LOGS ??= "false";
  process.env.WRANGLER_LOG_PATH ??= ".wrangler/logs";
  process.env.MINIFLARE_REGISTRY_PATH ??= ".wrangler/registry";

  // Wrangler snapshots its log path while the Cloudflare plugin is imported.
  const { cloudflare } = await import("@cloudflare/vite-plugin");

  const practiceRevision = command === "build"
    ? createHash("sha256").update(JSON.stringify((await import("./lib/approved-ai-practice")).approvedAiQuestions)).digest("hex")
    : "";

  return {
    define: { "process.env.NEXT_PUBLIC_PRACTICE_REVISION": JSON.stringify(practiceRevision) },
    server: {
      host: "0.0.0.0",
      ...(isCodexSeatbeltSandbox ? { watch: { useFsEvents: false, usePolling: true } } : {}),
    },
    plugins: [
      localPracticeSources(),
      vinext(),
      cloudflare({
        viteEnvironment: { name: "rsc", childEnvironments: ["ssr"] },
        config: localBindingConfig,
      }),
    ],
  };
});
