import { createHash } from "node:crypto";
import { chinaDateKey } from "./date";
import { runtimeEnv } from "./runtime";

export type HomepageEvent = "support_view" | "support_click" | "qq_copy";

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
