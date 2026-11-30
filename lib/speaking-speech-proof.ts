import { createHmac, timingSafeEqual } from "node:crypto";
import { runtimeEnv } from "@/lib/runtime";

function digest(text: string, expires: string) {
  const secret = runtimeEnv().SESSION_SECRET?.trim();
  if (secret) return createHmac("sha256", secret).update(`speaking:practice:v1:${expires}:${text}`).digest("hex");
}

export function signSpeakingSpeech(text: string) {
  const expires = String(Math.floor(Date.now() / 1000) + 7200);
  const signature = digest(text, expires);
  return signature ? `${expires}.${signature}` : undefined;
}

export function verifySpeakingSpeech(text: string, proof: unknown) {
  if (typeof proof !== "string") return false;
  const match = /^(\d{10})\.([0-9a-f]{64})$/.exec(proof);
  if (!match || Number(match[1]) <= Math.floor(Date.now() / 1000)) return false;
  const expected = digest(text, match[1]);
  return Boolean(expected && timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(match[2], "hex")));
}
