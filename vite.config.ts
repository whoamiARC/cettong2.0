import { createHash } from "node:crypto";
import vinext from "vinext";
import path from "node:path";
import { defineConfig } from "vite";
const CETTONG_DATABASE_ID = process.env.CETTONG_D1_DATABASE_ID ?? "00000000-0000-0000-0000-000000000001";

// macOS Seatbelt blocks FSEvents, so Codex previews need polling for HMR.
const isCodexSeatbeltSandbox = process.env.CODEX_SANDBOX === "seatbelt";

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
      vinext(),
      cloudflare({
        viteEnvironment: { name: "rsc", childEnvironments: ["ssr"] },
        config: localBindingConfig,
      }),
    ],
  };
});
