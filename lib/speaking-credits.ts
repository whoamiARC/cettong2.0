import { randomBytes } from "node:crypto";
import type { AfdianOrder } from "@/lib/afdian";
import { runtimeEnv } from "@/lib/runtime";
import { SPEAKING_PACK } from "@/lib/speaking-tasks";

const beijingToday = "date('now', '+8 hours')";

export type SpeakingCreditBalance = {
  freeRemaining: number;
  savedRemaining: number;
};

function creditsDb() {
  const db = runtimeEnv().DB;
  if (!db) throw new Error("Speaking credits database unavailable");
  return db;
}

export function speakingProduct() {
  const env = runtimeEnv();
  const plan = env.AFDIAN_SPEAKING_PLAN_ID?.trim();
  const sku = env.AFDIAN_SPEAKING_SKU_ID?.trim();
  return plan && sku && plan !== env.AFDIAN_PLAN_ID?.trim() && env.AFDIAN_API_TOKEN && env.AFDIAN_CREATOR_USER_ID
    ? { plan, sku }
    : null;
}

export async function getSpeakingCredits(userId: string) {
  const row = await creditsDb().prepare(`
    SELECT remaining AS savedRemaining,
      CASE WHEN COALESCE(last_free_date, '') < ${beijingToday} THEN 1 ELSE 0 END AS freeRemaining
    FROM speaking_credit_balances WHERE user_id = ?
  `).bind(userId).first<SpeakingCreditBalance>();
  return row ?? { freeRemaining: 1, savedRemaining: 0 };
}

export async function spendSpeakingCredit(userId: string) {
  return creditsDb().prepare(`
    INSERT INTO speaking_credit_balances (user_id, remaining, last_free_date)
    VALUES (?, 0, ${beijingToday})
    ON CONFLICT(user_id) DO UPDATE SET
      remaining = CASE WHEN COALESCE(last_free_date, '') < excluded.last_free_date THEN remaining ELSE remaining - 1 END,
      last_free_date = MAX(COALESCE(last_free_date, ''), excluded.last_free_date)
    WHERE COALESCE(last_free_date, '') < excluded.last_free_date OR remaining > 0
    RETURNING 0 AS freeRemaining, remaining AS savedRemaining
  `).bind(userId).first<SpeakingCreditBalance>();
}

export async function speakingCheckout(userId: string, product: NonNullable<ReturnType<typeof speakingProduct>>) {
  const id = `spk_${randomBytes(16).toString("hex")}`;
  await creditsDb().prepare("INSERT INTO speaking_checkouts (id, user_id, plan_id, sku_id) VALUES (?, ?, ?, ?)")
    .bind(id, userId, product.plan, product.sku).run();
  const url = new URL("https://afdian.com/order/create");
  url.searchParams.set("plan_id", product.plan);
  url.searchParams.set("product_type", "1");
  url.searchParams.set("sku", JSON.stringify([{ sku_id: product.sku, count: 1 }]));
  url.searchParams.set("custom_order_id", id);
  return url.toString();
}

export function speakingCheckoutId(order: AfdianOrder) {
  // Older checkout links also placed the ID in the editable remark.
  return [order.custom_order_id, order.remark].find((value) => typeof value === "string" && /^spk_[0-9a-f]{32}$/.test(value));
}

export async function creditSpeakingOrder(order: AfdianOrder) {
  const checkoutId = speakingCheckoutId(order);
  if (!checkoutId || order.status !== 2 || order.product_type !== 1 || order.sku_detail?.length !== 1) return false;
  const db = creditsDb();
  const checkout = await db.prepare("SELECT plan_id, sku_id FROM speaking_checkouts WHERE id = ?")
    .bind(checkoutId).first<{ plan_id: string; sku_id: string }>();
  const item = order.sku_detail[0];
  if (!checkout || checkout.plan_id !== order.plan_id || checkout.sku_id !== item.sku_id
    || !Number.isSafeInteger(item.count) || item.count < 1
    || Math.round(Number(order.total_amount) * 100) !== SPEAKING_PACK.priceFen * item.count) return false;
  await db.prepare(`
    INSERT INTO speaking_credit_orders (order_no, checkout_id, credits, paid_at) VALUES (?, ?, ?, ?)
    ON CONFLICT(order_no) DO NOTHING
  `).bind(order.out_trade_no, checkoutId, SPEAKING_PACK.credits * item.count, Date.now()).run();
  return true;
}
