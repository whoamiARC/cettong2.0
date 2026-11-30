import { createHash } from "node:crypto";
import { chinaDateKey } from "./date";
import { runtimeEnv } from "./runtime";
import { afdianPaymentTotals, type AfdianPaymentTotals } from "./supporters";

export type HomepageEvent = "support_view" | "support_click" | "qq_copy";
type HomepageDay = { day: string; supportSeen: number; supportClicked: number; qqCopied: number };
export type HomepageStats = { days: HomepageDay[]; payments: AfdianPaymentTotals };

function homepageDb() {
  const db = runtimeEnv().DB;
  if (!db) throw new Error("数据库暂不可用");
  return db;
}

export async function recordHomepageEvent(visitorId: string, event: HomepageEvent) {
  const day = chinaDateKey();
  const key = createHash("sha256").update(`homepage:${day}:${visitorId}`).digest("hex");
  const seen = Number(event === "support_view" || event === "support_click");
  const clicked = Number(event === "support_click");
  const copied = Number(event === "qq_copy");
  await homepageDb().prepare(`
    INSERT INTO homepage_daily_visitors (day, visitor_key, support_seen, support_clicked, qq_copied)
    SELECT ?, ?, ?, ?, ? FROM active_learners WHERE visitor_id = ?
    ON CONFLICT (day, visitor_key) DO UPDATE SET
      support_seen = MAX(homepage_daily_visitors.support_seen, excluded.support_seen),
      support_clicked = MAX(homepage_daily_visitors.support_clicked, excluded.support_clicked),
      qq_copied = MAX(homepage_daily_visitors.qq_copied, excluded.qq_copied)
    WHERE excluded.support_seen > homepage_daily_visitors.support_seen
       OR excluded.support_clicked > homepage_daily_visitors.support_clicked
       OR excluded.qq_copied > homepage_daily_visitors.qq_copied
  `).bind(day, key, seen, clicked, copied, visitorId).run();
}

export async function getHomepageStats(): Promise<HomepageStats> {
  const now = Date.now();
  const days = Array.from({ length: 7 }, (_, offset) => chinaDateKey(new Date(now - offset * 86_400_000)));
  const today = days[0];
  const firstDay = days[days.length - 1];
  const [daily, payments] = await Promise.all([
    homepageDb().prepare(`
      SELECT day, SUM(support_seen) AS supportSeen, SUM(support_clicked) AS supportClicked,
        SUM(qq_copied) AS qqCopied
      FROM homepage_daily_visitors
      WHERE day BETWEEN ? AND ?
      GROUP BY day
    `).bind(firstDay, today).all<HomepageDay>(),
    afdianPaymentTotals(Date.parse(`${firstDay}T00:00:00+08:00`), Date.parse(`${today}T00:00:00+08:00`), now),
  ]);
  const recorded = new Map(daily.results.map((row) => [row.day, row]));
  return { days: days.map((day) => recorded.get(day) ?? { day, supportSeen: 0, supportClicked: 0, qqCopied: 0 }), payments };
}
