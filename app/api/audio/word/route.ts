import { jsonError } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/request-security";
import { runtimeEnv } from "@/lib/runtime";
import { SPEECH_CF_MODEL, SPEECH_CF_VOICE } from "@/lib/practice-speech-key";

// 单词发音兜底：微信 / QQ 等内置浏览器没有 speechSynthesis 时，由服务器生成 mp3 并缓存到 R2。
const WORD_PATTERN = /^[a-z][a-z' -]{0,39}$/;
const CLOUDFLARE_FALLBACK_MODEL = "@cf/myshell-ai/melotts";
const inFlight = new Map<string, Promise<ArrayBuffer>>();

function audioResponse(body: BodyInit, source: "cloudflare" | "cache") {
  return new Response(body, {
    headers: {
      "content-type": "audio/mpeg",
      "cache-control": "public, max-age=31536000, immutable",
      "x-cettong-audio-source": source,
      "x-content-type-options": "nosniff",
    },
  });
}

async function toArrayBuffer(result: unknown): Promise<ArrayBuffer> {
  if (result instanceof ArrayBuffer) return result;
  if (result instanceof Uint8Array) return result.buffer.slice(result.byteOffset, result.byteOffset + result.byteLength) as ArrayBuffer;
  if (result instanceof ReadableStream) return new Response(result).arrayBuffer();
  if (result && typeof result === "object" && "audio" in result && typeof result.audio === "string") {
    const binary = atob(result.audio);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes.buffer;
  }
  throw new Error("Workers AI returned an unsupported audio response");
}

async function generate(ai: NonNullable<ReturnType<typeof runtimeEnv>["AI"]>, word: string) {
  try {
    return await toArrayBuffer(await ai.run(SPEECH_CF_MODEL, { text: word, speaker: SPEECH_CF_VOICE, encoding: "mp3" }));
  } catch (error) {
    console.error("Aura word speech failed; falling back to MeloTTS", error);
    return toArrayBuffer(await ai.run(CLOUDFLARE_FALLBACK_MODEL, { prompt: word, lang: "en" }));
  }
}

export async function GET(request: Request) {
  try {
    const word = (new URL(request.url).searchParams.get("w") ?? "").trim().toLowerCase().replace(/\s+/g, " ");
    if (!WORD_PATTERN.test(word)) return Response.json({ error: "单词格式不正确" }, { status: 400 });
    const env = runtimeEnv();
    const cacheKey = `word-speech/v1/${encodeURIComponent(word)}.mp3`;
    const cached = await env.FILES?.get(cacheKey);
    if (cached) return audioResponse(cached.body, "cache");
    if (!env.AI) return Response.json({ error: "朗读服务暂不可用" }, { status: 503 });

    let pending = inFlight.get(cacheKey);
    if (!pending) {
      // 只有真正需要生成时才计入频率限制，读缓存不受限
      await enforceRateLimit(request, "word-speech-generate", { limit: 300, windowSeconds: 86400 });
      pending = generate(env.AI, word);
      inFlight.set(cacheKey, pending);
    }
    const audio = await pending.finally(() => inFlight.delete(cacheKey));
    await env.FILES?.put(cacheKey, audio, { httpMetadata: { contentType: "audio/mpeg", cacheControl: "public, max-age=31536000, immutable" } });
    return audioResponse(audio, "cloudflare");
  } catch (error) {
    if (error instanceof Response) return error;
    if (error instanceof Error && /Workers AI|audio response/i.test(error.message)) {
      console.error("Word speech generation failed", error);
      return Response.json({ error: "朗读生成繁忙，请稍后再试" }, { status: 502 });
    }
    return jsonError(error);
  }
}
