import { env } from "cloudflare:workers";

type RuntimeEnv = {
  DB?: D1Database;
  FILES?: R2Bucket;
  AI?: {
    run(model: string, input: Record<string, unknown>): Promise<unknown>;
  };
  AFDIAN_CREATOR_USER_ID?: string;
  AFDIAN_API_TOKEN?: string;
  AFDIAN_PLAN_ID?: string;
  AFDIAN_SPEAKING_PLAN_ID?: string;
  AFDIAN_SPEAKING_SKU_ID?: string;
  AFDIAN_CREATOR_SLUG?: string;
  AFDIAN_CLIENT_ID?: string;
  AFDIAN_CLIENT_SECRET?: string;
  SESSION_SECRET?: string;
  CETTONG_ADMIN_TOKEN?: string;
  OPENAI_API_KEY?: string;
  DEEPSEEK_API_KEY?: string;
  OPENAI_TTS_MODEL?: string;
  OPENAI_TTS_VOICE?: string;
  WECHAT_CALLBACK_TOKEN?: string;
  WECHAT_IDENTITY_PEPPER?: string;
  WECHAT_CODE_PEPPER?: string;
};

export function runtimeEnv(): RuntimeEnv {
  return env as unknown as RuntimeEnv;
}

export function requiredSecret(name: keyof RuntimeEnv): string {
  const value = runtimeEnv()[name];
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`缺少服务端环境变量 ${name}`);
  }
  return value.trim();
}
