import { normalizeListeningTranscript } from "@/lib/english-speech";
import { generateSpeakingAudio } from "@/lib/deepseek-speaking";
import { SPEAKING_PRACTICE_LINE_MAX, speakingSentences, speakingTasks } from "@/lib/speaking-tasks";
import { verifySpeakingSpeech } from "@/lib/speaking-speech-proof";
import { jsonError } from "@/lib/auth";
import { assertSameOrigin, enforceRateLimit } from "@/lib/request-security";
import { runtimeEnv } from "@/lib/runtime";
import { practiceSpeechKey, SPEECH_DEFAULT_MODEL as DEFAULT_MODEL, SPEECH_DEFAULT_VOICE as DEFAULT_VOICE, SPEECH_CF_MODEL as CLOUDFLARE_VOICE_MODEL, SPEECH_CF_VOICE as CLOUDFLARE_VOICE } from "@/lib/practice-speech-key";

const audioGenerationInFlight = new Map<string, Promise<ArrayBuffer>>();

function audioResponse(body: BodyInit, source: "openai" | "cloudflare" | "cache") {
  return new Response(body, {
    headers: {
      "content-type": "audio/mpeg",
      "cache-control": "public, max-age=31536000, immutable",
      "x-cettong-audio-source": source,
      "x-content-type-options": "nosniff",
    },
  });
}

function decodeBase64Audio(value: string) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes.buffer;
}

async function audioArrayBuffer(result: unknown): Promise<ArrayBuffer> {
  if (result instanceof ArrayBuffer) return result;
  if (result instanceof Uint8Array) return result.buffer.slice(result.byteOffset, result.byteOffset + result.byteLength) as ArrayBuffer;
  if (result instanceof ReadableStream) return new Response(result).arrayBuffer();
  if (result && typeof result === "object" && "audio" in result && typeof result.audio === "string") {
    return decodeBase64Audio(result.audio);
  }
  throw new Error("Workers AI returned an unsupported audio response");
}

async function generateCloudflareAudio(ai: NonNullable<ReturnType<typeof runtimeEnv>["AI"]>, spokenText: string) {
  const result = await ai.run(CLOUDFLARE_VOICE_MODEL, {
    text: spokenText,
    speaker: CLOUDFLARE_VOICE,
    encoding: "mp3",
  });
  return audioArrayBuffer(result);
}

async function generateOpenAiAudio(apiKey: string, model: string, voice: string, spokenText: string) {
  const response = await fetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
    body: JSON.stringify({
      model,
      voice,
      input: spokenText,
      response_format: "mp3",
      instructions: "Read this as a lifelike CET English listening recording. Use a neutral educated American accent, realistic pacing, natural breathing, and brief pauses. Do not read the speaker labels W or M. When the script is a dialogue, make the two speakers clearly distinct. Pronounce every year, number, percentage, time, decimal, currency amount, and abbreviation entirely in English. Do not add, translate, summarize, or omit any content.",
    }),
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) {
    const detail = await response.text();
    console.error("OpenAI speech generation failed", response.status, detail.slice(0, 400));
    throw new Error("OpenAI speech generation failed");
  }
  return response.arrayBuffer();
}

async function practiceLineAudio(request: Request, text: unknown, proof: unknown) {
  if (typeof text !== "string" || !text || text.length > 3 * SPEAKING_PRACTICE_LINE_MAX + 2 || !verifySpeakingSpeech(text, proof)) {
    return Response.json({ error: "这段示范音频的链接已失效。" }, { status: 403 });
  }
  const apiKey = runtimeEnv().DEEPSEEK_API_KEY?.trim();
  if (!apiKey) return Response.json({ error: "示范音频暂不可用，请稍后重试。" }, { status: 503 });
  await enforceRateLimit(request, "speaking-practice-speech", { limit: 24, windowSeconds: 600 });
  try {
    const audio = await generateSpeakingAudio(apiKey, text);
    return new Response(audio, { headers: {
      "content-type": "audio/wav",
      "cache-control": "private, no-store",
      "x-cettong-audio-source": "deepseek",
      "x-content-type-options": "nosniff",
    } });
  } catch (error) {
    console.warn("Speaking practice audio generation failed", error instanceof Error ? error.name : "Unknown error");
    return Response.json({ error: "示范音频暂不可用，请稍后重试。" }, { status: 502 });
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const payload = await request.json() as { questionId?: string; sentenceIndex?: number; practiceText?: string; speechProof?: string };
    if (payload.practiceText !== undefined) return await practiceLineAudio(request, payload.practiceText, payload.speechProof);
    const questionId = typeof payload.questionId === "string" ? payload.questionId.trim() : "";
    const task = speakingTasks.find((item) => item.id === questionId);
    if (task) {
      const sentenceIndex = payload.sentenceIndex;
      if (sentenceIndex !== undefined && (task.kind !== "reading" || !Number.isInteger(sentenceIndex) || !speakingSentences(task.passage)[sentenceIndex])) {
        return Response.json({ error: "没有找到对应的示范音频" }, { status: 404 });
      }
      const file = sentenceIndex === undefined ? task.id : `${task.id}-${sentenceIndex}`;
      return new Response(null, { status: 303, headers: { location: `/speaking-demos/${file}.mp3?v=2`, "cache-control": "no-store" } });
    }
    const listening = (await import("@/lib/approved-ai-practice")).findApprovedAiQuestion(questionId);
    const transcript = payload.sentenceIndex === undefined && listening?.sectionKey === "listening" ? listening.transcript : undefined;
    if (!transcript) return Response.json({ error: "没有找到对应的示范音频" }, { status: 404 });

    const env = runtimeEnv();
    const apiKey = env.OPENAI_API_KEY?.trim();
    const model = env.OPENAI_TTS_MODEL?.trim() || DEFAULT_MODEL;
    const voice = env.OPENAI_TTS_VOICE?.trim() || DEFAULT_VOICE;
    const spokenText = normalizeListeningTranscript(transcript);
    const cacheKey = practiceSpeechKey(spokenText, apiKey, model, voice);
    const cached = await env.FILES?.get(cacheKey);
    if (cached) return audioResponse(cached.body, "cache");

    if (!apiKey && !env.AI) return Response.json({ error: "听力服务正在启动，请稍后再试", code: "TTS_NOT_CONFIGURED" }, { status: 503 });
    await enforceRateLimit(request, "practice-speech-generate", { limit: 12, windowSeconds: 86400 });
    let pending = audioGenerationInFlight.get(cacheKey);
    if (!pending) {
      pending = apiKey
        ? generateOpenAiAudio(apiKey, model, voice, spokenText)
        : generateCloudflareAudio(env.AI!, spokenText);
      audioGenerationInFlight.set(cacheKey, pending);
    }
    const audio = await pending.finally(() => audioGenerationInFlight.delete(cacheKey));
    await env.FILES?.put(cacheKey, audio, { httpMetadata: { contentType: "audio/mpeg", cacheControl: "public, max-age=31536000, immutable" } });
    return audioResponse(audio, apiKey ? "openai" : "cloudflare");
  } catch (error) {
    if (error instanceof Error && /speech generation|Workers AI|audio response/i.test(error.message)) {
      console.error("Listening speech generation failed", error);
      return Response.json({ error: "听力生成繁忙，请稍后再试" }, { status: 502 });
    }
    return jsonError(error);
  }
}
