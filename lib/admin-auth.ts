import { createHash, timingSafeEqual } from "node:crypto";
import { enforceRateLimit } from "./request-security";
import { runtimeEnv } from "./runtime";

export async function rejectUnauthorizedAdmin(request: Request) {
  const expected = runtimeEnv().CETTONG_ADMIN_TOKEN?.trim();
  const given = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (expected && expected.length >= 12 && given) {
    const actualDigest = createHash("sha256").update(given).digest();
    const expectedDigest = createHash("sha256").update(expected).digest();
    if (timingSafeEqual(actualDigest, expectedDigest)) return null;
  }
  await enforceRateLimit(request, "supporters-admin-denied", { limit: 20, windowSeconds: 3600 });
  return Response.json({ error: "管理口令不正确" }, { status: 401, headers: { "cache-control": "no-store" } });
}
