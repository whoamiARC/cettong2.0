import { rejectUnauthorizedAdmin } from "@/lib/admin-auth";
import { jsonError } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/request-security";
import { runtimeEnv } from "@/lib/runtime";

const headers = { "cache-control": "no-store" };

function database() {
  const db = runtimeEnv().DB;
  if (!db) throw new Error("数据库暂不可用");
  return db;
}

export async function GET(request: Request) {
  try {
    const denied = await rejectUnauthorizedAdmin(request);
    if (denied) return denied;
    const params = new URL(request.url).searchParams;
    const before = Number(params.get("before") ?? Number.MAX_SAFE_INTEGER);
    const filter = params.get("filter") ?? "reported";
    const sort = params.get("sort") ?? "newest";
    const popular = sort === "popular" ? 1 : 0;
    const cursor = params.get("cursor");
    const parts = cursor?.match(/^(\d+):(\d+):(\d+)$/)?.slice(1).map(Number);
    if (!Number.isSafeInteger(before) || before <= 0 || !["all", "reported", "hidden"].includes(filter)
      || !["newest", "popular"].includes(sort)
      || (cursor !== null && (!parts || !parts.every(Number.isSafeInteger) || parts[2] === 0))) {
      return Response.json({ error: "筛选、排序或分页条件无效" }, { status: 400, headers });
    }
    const [cursorLikes, cursorTime, cursorId] = parts ?? [Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER];
    const { results } = await database().prepare(`
      WITH messages AS (
        SELECT m.id, m.body, m.category, m.admin_hidden AS adminHidden, m.created_at AS createdAt,
          substr(u.display_name, 1, 24) AS name,
          (SELECT COUNT(*) FROM wall_reactions r WHERE r.message_id = m.id) AS likes,
          (SELECT COUNT(*) FROM wall_reports r WHERE r.message_id = m.id AND r.reviewed = 0) AS pendingReports,
          (SELECT COUNT(*) FROM wall_reports r WHERE r.message_id = m.id) AS totalReports
        FROM wall_messages m JOIN users u ON u.id = m.user_id
        WHERE m.id < ?
      )
      SELECT * FROM messages
      WHERE (? = 'all' OR (? = 'reported' AND pendingReports > 0)
        OR (? = 'hidden' AND (adminHidden = 1 OR pendingReports >= 3)))
        AND (CASE WHEN ? THEN likes ELSE 0 END, createdAt, id) < (?, ?, ?)
      ORDER BY CASE WHEN ? THEN likes ELSE 0 END DESC, createdAt DESC, id DESC LIMIT 21
    `).bind(before, filter, filter, filter, popular, cursorLikes, cursorTime, cursorId, popular).all<{ id: number; createdAt: number; likes: number }>();
    const last = results[20] ? results[19] : null;
    return Response.json({
      items: results.slice(0, 20),
      nextCursor: last?.id ?? null,
      nextPage: last ? `${popular ? last.likes : 0}:${last.createdAt}:${last.id}` : null,
    }, { headers });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const denied = await rejectUnauthorizedAdmin(request);
    if (denied) return denied;
    const payload = await request.json() as { id?: unknown; action?: unknown };
    const id = payload?.id;
    const action = payload?.action;
    if (typeof id !== "number" || !Number.isSafeInteger(id) || id <= 0 || (action !== "hide" && action !== "restore")) {
      return Response.json({ error: "留言编号或操作无效" }, { status: 400, headers });
    }
    const db = database();
    const [updated] = await db.batch([
      db.prepare("UPDATE wall_messages SET admin_hidden = ? WHERE id = ? RETURNING id").bind(action === "hide" ? 1 : 0, id),
      db.prepare("UPDATE wall_reports SET reviewed = 1 WHERE message_id = ? AND reviewed = 0").bind(id),
    ]);
    if (!updated.results.length) return Response.json({ error: "这条留言已删除" }, { status: 404, headers });
    return Response.json({ ok: true }, { headers });
  } catch (error) {
    return jsonError(error);
  }
}
