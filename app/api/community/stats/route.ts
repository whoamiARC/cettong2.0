import { jsonError } from "@/lib/auth";
import { runtimeEnv } from "@/lib/runtime";
import { ACTIVE_WINDOW_MINUTES } from "@/lib/presence-cookie";

type Snapshot = { registeredUsers: number; activeLearners: number; measuredAt: number };
const snapshotKey = "community/learner-counts-v1.json";
const freshMs = 60_000;
let recent: Snapshot | null = null;

function response(snapshot: Snapshot, stale = false) {
  return Response.json({
    ...snapshot, activeLearners: stale ? null : snapshot.activeLearners,
    windowMinutes: ACTIVE_WINDOW_MINUTES, stale,
  }, { headers: { "cache-control": "public, max-age=15" } });
}

export async function GET() {
  const { DB, FILES } = runtimeEnv();
  const now = Date.now();
  if (recent && now - recent.measuredAt < freshMs) return response(recent);
  try {
    const stored = await (await FILES?.get(snapshotKey))?.json<Snapshot>();
    if (stored && Number.isSafeInteger(stored.registeredUsers) && stored.registeredUsers >= 0
      && Number.isSafeInteger(stored.activeLearners) && stored.activeLearners >= 0
      && Number.isSafeInteger(stored.measuredAt) && stored.measuredAt <= now
      && (!recent || stored.measuredAt > recent.measuredAt)) recent = stored;
  } catch { /* The database remains usable when snapshot storage is unavailable. */ }
  if (recent && now - recent.measuredAt < freshMs) return response(recent);
  try {
    if (!DB) throw new Error("数据库暂不可用");
    const since = now - ACTIVE_WINDOW_MINUTES * 60_000;
    const counts = await DB.prepare(`
      SELECT (SELECT COUNT(*) FROM users) AS registeredUsers,
        (SELECT COUNT(*) FROM active_learners WHERE last_seen_at >= ?) AS activeLearners
    `).bind(since).first<Omit<Snapshot, "measuredAt">>();
    if (!counts) throw new Error("人数暂不可用");
    const snapshot = { ...counts, measuredAt: now };
    recent = snapshot;
    try { await FILES?.put(snapshotKey, JSON.stringify(snapshot)); }
    catch { /* A storage failure must not hide the database result. */ }
    return response(snapshot);
  } catch (error) {
    return recent ? response(recent, true) : jsonError(error);
  }
}
