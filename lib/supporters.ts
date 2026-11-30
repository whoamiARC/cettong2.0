import { createHash } from "node:crypto";
import { runtimeEnv } from "./runtime";

// 打赏致谢墙：爱发电订单 → 待审核 → 管理员通过 → 首页滚动展示。
// 表结构在第一次使用时自动创建，部署后不需要手动执行数据库迁移。

export type SupporterStatus = "pending" | "approved" | "hidden";
export type SupporterRow = {
  id: string;
  source: string;
  afdian_user_id: string | null;
  display_name: string;
  message: string;
  raw_name: string;
  raw_remark: string;
  amount_fen: number;
  status: SupporterStatus;
  paid_at: number;
  created_at: number;
  updated_at: number;
};
export type PublicSupporter = { name: string; message: string; month: string };

const AFDIAN_API = "https://afdian.com/api/open";
const DEFAULT_REMARKS = ["CET通学习会员", "CET通学习会员 "];
export const ANONYMOUS_NAME = "一位同学";
let tableReady: Promise<unknown> | null = null;

function db() {
  const d1 = runtimeEnv().DB;
  if (!d1) throw new Response(JSON.stringify({ error: "数据库暂时不可用" }), { status: 503, headers: { "content-type": "application/json; charset=utf-8" } });
  return d1;
}

export async function ensureSupportersTable() {
  const d1 = db();
  tableReady ??= d1.batch([
    d1.prepare(`CREATE TABLE IF NOT EXISTS supporters (
      id TEXT PRIMARY KEY,
      source TEXT NOT NULL DEFAULT 'afdian',
      afdian_user_id TEXT,
      display_name TEXT NOT NULL DEFAULT '',
      message TEXT NOT NULL DEFAULT '',
      raw_name TEXT NOT NULL DEFAULT '',
      raw_remark TEXT NOT NULL DEFAULT '',
      amount_fen INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending',
      paid_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )`),
    d1.prepare("CREATE INDEX IF NOT EXISTS supporters_status_paid_idx ON supporters (status, paid_at)"),
  ]).catch((error) => { tableReady = null; throw error; });
  await tableReady;
  return d1;
}

/** 根据留言决定展示方式：写“匿名”则匿名展示，写“不上墙”则不展示。 */
export function interpretRemark(remark: string | undefined | null) {
  const raw = (remark ?? "").trim();
  const cleaned = DEFAULT_REMARKS.includes(raw) ? "" : raw;
  const hidden = /不上墙|不要上墙|不展示|不要展示/.test(cleaned);
  const anonymous = /匿名/.test(cleaned);
  const message = cleaned
    .replace(/[（(]?\s*(匿名|不上墙|不要上墙|不展示|不要展示)\s*[)）]?/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40);
  return { hidden, anonymous, message };
}

function cleanName(name: string | undefined | null) {
  return (name ?? "").replace(/\s+/g, " ").trim().slice(0, 16);
}

type AfdianOrderLike = {
  out_trade_no: string;
  user_id: string;
  total_amount?: string;
  status?: number;
  remark?: string;
  create_time?: number;
};
type AfdianSponsor = { user?: { user_id?: string; name?: string } };

async function afdianCall<T>(path: string, params: Record<string, unknown>): Promise<T> {
  const env = runtimeEnv();
  const userId = env.AFDIAN_CREATOR_USER_ID?.trim();
  const token = env.AFDIAN_API_TOKEN?.trim();
  if (!userId || !token) throw new Error("还没有配置爱发电 API（AFDIAN_CREATOR_USER_ID / AFDIAN_API_TOKEN）");
  const paramsText = JSON.stringify(params);
  const ts = Math.floor(Date.now() / 1000);
  const sign = createHash("md5").update(`${token}params${paramsText}ts${ts}user_id${userId}`).digest("hex");
  const response = await fetch(`${AFDIAN_API}/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ user_id: userId, params: paramsText, ts, sign }),
    signal: AbortSignal.timeout(15000),
  });
  const result = await response.json() as { ec: number; em?: string; data?: T };
  if (!response.ok || result.ec !== 200 || !result.data) throw new Error(result.em || `爱发电接口 ${path} 调用失败`);
  return result.data;
}

export async function afdianSponsorName(afdianUserId: string) {
  try {
    const data = await afdianCall<{ list?: AfdianSponsor[] }>("query-sponsor", { page: 1, per_page: 1, user_id: afdianUserId });
    return cleanName(data.list?.find((item) => item.user?.user_id === afdianUserId)?.user?.name ?? data.list?.[0]?.user?.name);
  } catch {
    return "";
  }
}

/** 记录一笔爱发电订单（已存在则忽略，不会覆盖你审核过的内容）。返回是否为新记录。 */
export async function recordAfdianOrder(order: AfdianOrderLike, sponsorName?: string) {
  if (order.status !== undefined && order.status !== 2) return false;
  const d1 = await ensureSupportersTable();
  const existing = await d1.prepare("SELECT id FROM supporters WHERE id = ?").bind(`afdian:${order.out_trade_no}`).first();
  if (existing) return false;
  const rawName = cleanName(sponsorName) || await afdianSponsorName(order.user_id);
  const { hidden, anonymous, message } = interpretRemark(order.remark);
  const now = Date.now();
  const paidAt = order.create_time ? order.create_time * 1000 : now;
  const amountFen = Math.max(0, Math.round(Number(order.total_amount ?? 0) * 100) || 0);
  await d1.prepare(`INSERT OR IGNORE INTO supporters
    (id, source, afdian_user_id, display_name, message, raw_name, raw_remark, amount_fen, status, paid_at, created_at, updated_at)
    VALUES (?, 'afdian', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(`afdian:${order.out_trade_no}`, order.user_id, anonymous || !rawName ? ANONYMOUS_NAME : rawName, message, rawName, (order.remark ?? "").slice(0, 200), amountFen, hidden ? "hidden" : "pending", paidAt, now, now)
    .run();
  return true;
}

/** 从爱发电拉取全部历史订单（最多 2000 笔），新订单进入“待审核”。 */
export async function syncAfdianSupporters() {
  const names = new Map<string, string>();
  for (let page = 1; page <= 20; page += 1) {
    const data = await afdianCall<{ list?: AfdianSponsor[]; total_page?: number }>("query-sponsor", { page, per_page: 100 });
    for (const item of data.list ?? []) if (item.user?.user_id) names.set(item.user.user_id, cleanName(item.user.name));
    if (!data.list?.length || page >= (data.total_page ?? 1)) break;
  }
  let added = 0;
  let scanned = 0;
  for (let page = 1; page <= 20; page += 1) {
    const data = await afdianCall<{ list?: AfdianOrderLike[]; total_page?: number }>("query-order", { page, per_page: 100 });
    for (const order of data.list ?? []) {
      scanned += 1;
      if (await recordAfdianOrder(order, names.get(order.user_id) || ANONYMOUS_NAME)) added += 1;
    }
    if (!data.list?.length || page >= (data.total_page ?? 1)) break;
  }
  return { scanned, added };
}

export async function listPublicSupporters(limit = 80): Promise<{ count: number; items: PublicSupporter[] }> {
  const d1 = await ensureSupportersTable();
  const countRow = await d1.prepare("SELECT COUNT(*) AS n FROM supporters WHERE status = 'approved'").first<{ n: number }>();
  const rows = await d1.prepare("SELECT display_name, message, paid_at FROM supporters WHERE status = 'approved' ORDER BY paid_at DESC LIMIT ?").bind(limit).all<Pick<SupporterRow, "display_name" | "message" | "paid_at">>();
  return {
    count: Number(countRow?.n ?? 0),
    items: (rows.results ?? []).map((row) => ({
      name: row.display_name || ANONYMOUS_NAME,
      message: row.message,
      month: new Date(row.paid_at).toLocaleDateString("zh-CN", { timeZone: "Asia/Shanghai", year: "numeric", month: "numeric" }),
    })),
  };
}

export async function listAllSupporters() {
  const d1 = await ensureSupportersTable();
  const rows = await d1.prepare("SELECT * FROM supporters ORDER BY CASE status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END, paid_at DESC LIMIT 500").all<SupporterRow>();
  return rows.results ?? [];
}

export type AfdianPaymentTotals = {
  todayOrders: number;
  todayAmountFen: number;
  recentOrders: number;
  recentAmountFen: number;
};

export async function afdianPaymentTotals(firstDay: number, today: number, now: number): Promise<AfdianPaymentTotals> {
  const d1 = await ensureSupportersTable();
  const totals = await d1.prepare(`
    SELECT COUNT(*) AS recentOrders, COALESCE(SUM(amount_fen), 0) AS recentAmountFen,
      COUNT(*) FILTER (WHERE paid_at >= ?) AS todayOrders,
      COALESCE(SUM(amount_fen) FILTER (WHERE paid_at >= ?), 0) AS todayAmountFen
    FROM supporters
    WHERE source = 'afdian' AND amount_fen > 0 AND paid_at BETWEEN ? AND ?
  `).bind(today, today, firstDay, now).first<AfdianPaymentTotals>();
  return totals ?? { todayOrders: 0, todayAmountFen: 0, recentOrders: 0, recentAmountFen: 0 };
}

export async function addManualSupporter(input: { name?: string; message?: string; status?: SupporterStatus }) {
  const d1 = await ensureSupportersTable();
  const now = Date.now();
  const name = cleanName(input.name) || ANONYMOUS_NAME;
  await d1.prepare(`INSERT INTO supporters (id, source, display_name, message, raw_name, status, paid_at, created_at, updated_at)
    VALUES (?, 'manual', ?, ?, ?, ?, ?, ?, ?)`)
    .bind(`manual:${crypto.randomUUID()}`, name, (input.message ?? "").trim().slice(0, 40), name, input.status ?? "approved", now, now, now)
    .run();
}

export async function updateSupporter(id: string, patch: { status?: SupporterStatus; name?: string; message?: string }) {
  const d1 = await ensureSupportersTable();
  const sets: string[] = [];
  const values: unknown[] = [];
  if (patch.status && ["pending", "approved", "hidden"].includes(patch.status)) { sets.push("status = ?"); values.push(patch.status); }
  if (typeof patch.name === "string") { sets.push("display_name = ?"); values.push(cleanName(patch.name) || ANONYMOUS_NAME); }
  if (typeof patch.message === "string") { sets.push("message = ?"); values.push(patch.message.trim().slice(0, 40)); }
  if (!sets.length) return;
  sets.push("updated_at = ?"); values.push(Date.now());
  await d1.prepare(`UPDATE supporters SET ${sets.join(", ")} WHERE id = ?`).bind(...values, id).run();
}

export async function deleteSupporter(id: string) {
  const d1 = await ensureSupportersTable();
  await d1.prepare("DELETE FROM supporters WHERE id = ?").bind(id).run();
}

/** 管理口令：Worker 密钥 CETTONG_ADMIN_TOKEN。没配置时管理接口一律拒绝。 */
