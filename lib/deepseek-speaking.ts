type ChatMessage = { role: "system" | "user"; content: string };
type DeepSeekEndpoint = "/v1/tools/asr" | "/v1/tools/tts" | "/chat/completions";

async function deepSeekRequest(apiKey: string, endpoint: DeepSeekEndpoint, body: FormData | Record<string, unknown>) {
  const headers = new Headers({ authorization: `Bearer ${apiKey}` });
  if (!(body instanceof FormData)) headers.set("content-type", "application/json");
  const response = await fetch(`https://api.deepseek.com${endpoint}`, {
    method: "POST",
    headers,
    body: body instanceof FormData ? body : JSON.stringify(body),
    // Workers rejects redirect: "error". Inspect the status without following a redirect.
    redirect: "manual",
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) {
    await response.body?.cancel();
    console.warn("DeepSeek returned an HTTP error", endpoint, response.status);
    throw new Error(`DeepSeek ${endpoint} HTTP ${response.status}`);
  }
  return response;
}

export async function transcribeSpeakingAudio(apiKey: string, audio: Blob) {
  const form = new FormData();
  form.set("file", audio, "speaking.wav");
  const result = await (await deepSeekRequest(apiKey, "/v1/tools/asr", form)).json() as { text?: unknown };
  if (typeof result.text !== "string") throw new Error("DeepSeek ASR response missing text");
  return result.text;
}

export async function generateSpeakingFeedback(apiKey: string, messages: readonly ChatMessage[]) {
  const response = await deepSeekRequest(apiKey, "/chat/completions", {
    model: "deepseek-flash",
    messages,
    thinking: { type: "disabled" },
    response_format: { type: "json_object" },
    max_tokens: 620,
  });
  return response.json();
}

export async function generateSpeakingAudio(apiKey: string, text: string) {
  const response = await deepSeekRequest(apiKey, "/v1/tools/tts", {
    text, format: "wav", voice_id: "stella", filter_markdown: false,
  });
  if (!response.body || !/^audio\/(?:wav|wave|x-wav)\b/i.test(response.headers.get("content-type") ?? "")) {
    await response.body?.cancel();
    throw new Error("DeepSeek TTS response missing WAV audio");
  }
  return response.body;
}
