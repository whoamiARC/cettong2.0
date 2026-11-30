import { createHash } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { memberships, users, webhookEvents } from "@/db/schema";
import { requiredSecret, runtimeEnv } from "./runtime";

export type AfdianOrder = {
  out_trade_no: string;
  custom_order_id?: string;
  user_id: string;
  user_private_id?: string;
  plan_id: string;
  month: number;
  total_amount: string;
  status: number;
  product_type?: number;
  sku_detail?: Array<{ sku_id: string; count: number }>;
  remark?: string;
  create_time?: number;
};

export function buildPaymentUrl(userId: string) {
  const planId = requiredSecret("AFDIAN_PLAN_ID");
  const url = new URL("https://ifdian.net/order/create");
  url.searchParams.set("plan_id", planId);
  url.searchParams.set("product_type", "0");
  url.searchParams.set("month", "1");
  url.searchParams.set("custom_order_id", userId);
  url.searchParams.set("remark", "CET通学习会员");
  return url.toString();
}

export function buildOauthAuthorizeUrl(origin: string, state: string) {
  const clientId = requiredSecret("AFDIAN_CLIENT_ID");
  const redirectUri = `${origin}/api/auth/afdian/callback`;
  const url = new URL("https://afdian.net/oauth2/authorize");
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "basic");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("state", state);
  return url.toString();
}

export async function exchangeOauthCode(origin: string, code: string) {
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: requiredSecret("AFDIAN_CLIENT_ID"),
    client_secret: requiredSecret("AFDIAN_CLIENT_SECRET"),
    code,
    redirect_uri: `${origin}/api/auth/afdian/callback`,
  });
  const response = await fetch("https://afdian.net/api/oauth2/access_token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  const result = await response.json() as { ec: number; em?: string; data?: { user_id: string; user_private_id?: string; name?: string; avatar?: string } };
  if (!response.ok || result.ec !== 200 || !result.data?.user_id) throw new Error(result.em || "爱发电授权失败");
  return result.data;
}

export async function queryOrder(orderNo: string) {
  const userId = requiredSecret("AFDIAN_CREATOR_USER_ID");
  const token = requiredSecret("AFDIAN_API_TOKEN");
  const params = JSON.stringify({ out_trade_no: orderNo });
  const ts = Math.floor(Date.now() / 1000);
  const sign = createHash("md5").update(`${token}params${params}ts${ts}user_id${userId}`).digest("hex");
  const response = await fetch("https://afdian.com/api/open/query-order", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ user_id: userId, params, ts, sign }),
  });
  const result = await response.json() as { ec: number; em?: string; data?: { list?: AfdianOrder[] } };
  if (!response.ok || result.ec !== 200) throw new Error(result.em || "订单查询失败");
  return result.data?.list?.find((item) => item.out_trade_no === orderNo) ?? null;
}

export async function activateMembership(order: AfdianOrder, rawPayload: string, eventType = "afdian.order") {
  if (order.status !== 2) throw new Error("订单未支付成功");
  if (order.plan_id !== requiredSecret("AFDIAN_PLAN_ID")) throw new Error("订单不属于 CET通会员方案");
  const amountFen = Math.round(Number(order.total_amount) * 100);
  if (!Number.isFinite(amountFen) || amountFen < 990) throw new Error("订单实付金额不足 9.9 元");

  const db = getDb();
  const [existing] = await db.select({ id: memberships.id }).from(memberships).where(eq(memberships.orderNo, order.out_trade_no)).limit(1);
  if (existing) return { duplicate: true };

  let [user] = order.custom_order_id
    ? await db.select().from(users).where(eq(users.id, order.custom_order_id)).limit(1)
    : [];
  if (!user) [user] = await db.select().from(users).where(eq(users.afdianUserId, order.user_id)).limit(1);
  if (!user) throw new Error("订单尚未关联站内账号，请先使用付款的爱发电账号登录 CET通");

  if (!user.afdianUserId) {
    await db.update(users).set({ afdianUserId: order.user_id, afdianPrivateId: order.user_private_id ?? null, updatedAt: new Date() }).where(eq(users.id, user.id));
  }

  const [latest] = await db.select().from(memberships)
    .where(and(eq(memberships.userId, user.id), eq(memberships.status, "active")))
    .orderBy(desc(memberships.expiresAt)).limit(1);
  const now = new Date();
  const base = latest?.expiresAt && latest.expiresAt > now ? latest.expiresAt : now;
  const months = Math.max(1, Math.min(36, Number(order.month) || 1));
  const expiresAt = new Date(base.getTime() + months * 31 * 86400000);

  await db.insert(memberships).values({
    userId: user.id,
    orderNo: order.out_trade_no,
    planId: order.plan_id,
    status: "active",
    source: "afdian",
    amountFen,
    startedAt: now,
    expiresAt,
    createdAt: now,
  });
  await db.insert(webhookEvents).values({
    externalId: order.out_trade_no,
    eventType,
    payload: rawPayload,
    processedAt: now,
  }).onConflictDoNothing();
  return { duplicate: false, userId: user.id, expiresAt };
}

export function paymentConfiguration() {
  const env = runtimeEnv();
  return {
    oauthReady: Boolean(env.AFDIAN_CLIENT_ID && env.AFDIAN_CLIENT_SECRET),
    paymentReady: Boolean(env.AFDIAN_PLAN_ID && env.AFDIAN_API_TOKEN && env.AFDIAN_CREATOR_USER_ID),
  };
}
