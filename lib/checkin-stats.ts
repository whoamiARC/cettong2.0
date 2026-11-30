import { createHash } from "node:crypto";
import { chinaDateKey } from "./date";
import { runtimeEnv } from "./runtime";

export type CheckinEvent = "view" | "click";
export type CheckinDay = { day: string; viewed: number; clicked: number };
export type CheckinStats = { days: CheckinDay[] };

function checkinDb() {
  const db = runtimeEnv().DB;
  if (!db) throw new Error("数据库暂不可用");
  return db;
}

export async function recordCheckinEvent(visitorId: string, event: CheckinEvent) {
  const day = chinaDateKey();
  const visitorKey = createHash("sha256").update(`checkin:${day}:${visitorId}`).digest("hex");
  await checkinDb().prepare(`
    INSERT INTO checkin_daily_visitors (day, visitor_key, clicked)
    SELECT ?, ?, ? FROM active_learners WHERE visitor_id = ?
    ON CONFLICT (day, visitor_key) DO UPDATE SET clicked = excluded.clicked
    WHERE excluded.clicked > checkin_daily_visitors.clicked
  `).bind(day, visitorKey, Number(event === "click"), visitorId).run();
}

export async function getCheckinStats(): Promise<CheckinStats> {
  const now = Date.now();
  const days = Array.from({ length: 7 }, (_, offset) => chinaDateKey(new Date(now - offset * 86_400_000)));
  const { results } = await checkinDb().prepare(`
    SELECT day, COUNT(*) AS viewed, SUM(clicked) AS clicked
    FROM checkin_daily_visitors
    WHERE day BETWEEN ? AND ?
    GROUP BY day
  `).bind(days[days.length - 1], days[0]).all<CheckinDay>();
  const recordedDays = new Map(results.map((row) => [row.day, row]));
  return { days: days.map((day) => recordedDays.get(day) ?? { day, viewed: 0, clicked: 0 }) };
}
