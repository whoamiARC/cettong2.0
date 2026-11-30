import { createHash } from "node:crypto";
import { runtimeEnv } from "./runtime";

function jsonResponse(message: string, status: number, headers?: HeadersInit) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...headers },
  });
}

export function assertSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return;
  let actualOrigin = "";
  try {
    actualOrigin = new URL(origin).origin;
  } catch {
    throw jsonResponse("请求来源无效，请刷新页面后重试", 403);
  }
  if (actualOrigin !== new URL(request.url).origin) {
    throw jsonResponse("请求来源无效，请刷新页面后重试", 403);
  }
}

function clientIp(request: Request) {
  return request.headers.get("cf-connecting-ip")
    ?? request.headers.get("x-real-ip")
    ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    ?? "";
}

export async function enforceRateLimit(
  request: Request,
  namespace: string,
  options: { limit: number; windowSeconds: number },
) {
  const ip = clientIp(request);
  if (!ip) return;
  const d1 = runtimeEnv().DB;
  if (!d1) throw jsonResponse("账号服务暂时不可用，请稍后重试", 503);

  const now = Date.now();
  const nextReset = now + options.windowSeconds * 1000;
  const key = createHash("sha256").update(`${namespace}:${ip}`).digest("hex");
  const row = await d1.prepare(`
    INSERT INTO request_rate_limits (key, attempts, reset_at, updated_at)
    VALUES (?, 1, ?, ?)
    ON CONFLICT(key) DO UPDATE SET
      attempts = CASE WHEN request_rate_limits.reset_at <= ? THEN 1 ELSE request_rate_limits.attempts + 1 END,
      reset_at = CASE WHEN request_rate_limits.reset_at <= ? THEN excluded.reset_at ELSE request_rate_limits.reset_at END,
      updated_at = excluded.updated_at
    RETURNING attempts, reset_at
  `).bind(key, nextReset, now, now, now).first<{ attempts: number; reset_at: number }>();

  // A small deterministic sample of requests clears inactive limiter keys.
  if (key.startsWith("00")) {
    await d1.prepare("DELETE FROM request_rate_limits WHERE reset_at < ? AND key <> ?")
      .bind(now - 86400000, key).run();
  }

  if (row && row.attempts > options.limit) {
    const retryAfter = Math.max(1, Math.ceil((row.reset_at - now) / 1000));
    const waitText = retryAfter < 60
      ? `${retryAfter} 秒`
      : `${Math.ceil(retryAfter / 60)} 分钟`;
    throw jsonResponse(`尝试次数较多，请 ${waitText}后再试`, 429, { "retry-after": String(retryAfter) });
  }
}
