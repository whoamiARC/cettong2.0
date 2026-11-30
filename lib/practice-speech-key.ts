import { createHash } from "node:crypto";

export const SPEECH_DEFAULT_MODEL = "gpt-4o-mini-tts";
export const SPEECH_DEFAULT_VOICE = "marin";
export const SPEECH_CF_MODEL = "@cf/deepgram/aura-2-en";
export const SPEECH_CF_VOICE = "luna";

export function practiceSpeechKey(spokenText: string, apiKey: string | undefined, model: string, voice: string) {
  const provider = apiKey ? `openai:${model}:${voice}` : `cloudflare:${SPEECH_CF_MODEL}:${SPEECH_CF_VOICE}:melo-fallback`;
  return `practice-speech/v2/${createHash("sha256").update(`${provider}:${spokenText}`).digest("hex")}.mp3`;
}
