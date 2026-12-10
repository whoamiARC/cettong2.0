import { createHash } from "node:crypto";
import { requiredSecret } from "@/lib/runtime";

const planId = "9de43d2ac7d811f19d5f52540025c377";
type Plan = { plan_id?: string; stock?: unknown; skus?: { stock?: unknown }[] };
let cached: { value: number | null; expires: number } | undefined;

function quantity(value: unknown) {
  if (typeof value !== "number" && !(typeof value === "string" && /^\d+$/.test(value))) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}

async function readStock() {
  const userId = requiredSecret("AFDIAN_CREATOR_USER_ID");
  const token = requiredSecret("AFDIAN_API_TOKEN");
  const ts = Math.floor(Date.now() / 1000);
  const params = JSON.stringify({ plan_id: planId });
  const sign = createHash("md5").update(`${token}params${params}ts${ts}user_id${userId}`).digest("hex");
  const response = await fetch("https://afdian.com/api/open/query-plan", {
    method: "POST", headers: { "content-type": "application/json" }, redirect: "manual",
    body: JSON.stringify({ user_id: userId, params, ts, sign }), signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) { console.warn("Pack inventory HTTP status", response.status); return null; }
  const result = await response.json() as { ec: number; data?: { plan?: Plan } };
  const plan = result.data?.plan;
  if (result.ec !== 200 || plan?.plan_id !== planId) {
    console.warn("Pack inventory rejected", result.ec, Boolean(plan), plan?.plan_id === planId);
    return null;
  }
  if (!plan.skus?.length) {
    console.info("Pack inventory without variants", typeof plan.stock, plan.stock === "");
    return quantity(plan.stock);
  }
  let total = 0;
  for (const sku of plan.skus) {
    const n = quantity(sku.stock);
    if (n === null) {
      console.info("Pack inventory has no numeric stock", sku.stock === "", sku.stock === null, sku.stock === undefined, typeof sku.stock);
      return null;
    }
    total += n;
  }
  return quantity(total);
}

export async function GET() {
  const now = Date.now();
  let remaining: number | null;
  if (!cached || now >= cached.expires) {
    // Workers may only settle upstream I/O in the request that started it.
    remaining = await readStock().catch((error: unknown) => {
      console.warn("Pack inventory unavailable", error instanceof Error ? error.message.replace(/[a-z0-9_-]{24,}/gi, "[redacted]").slice(0, 160) : "unknown");
      return null;
    });
    cached = { value: remaining, expires: Date.now() + 30_000 };
  } else remaining = cached.value;
  return Response.json({ remaining }, { headers: {
    "access-control-allow-origin": "https://www.cettong.cn",
    "cache-control": "public, max-age=15",
  } });
}
