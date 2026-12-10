import { getSessionUser, jsonError, requireSession } from "@/lib/auth";
import { assertSameOrigin, enforceRateLimit } from "@/lib/request-security";
import { runtimeEnv } from "@/lib/runtime";

function database() {
  const db = runtimeEnv().DB;
  if (!db) throw new Error("数据库暂不可用");
  return db;
}

export async function GET(request: Request) {
  try {
    const viewer = await getSessionUser(request);
    const viewerId = viewer?.id ?? "";
    const before = Number(new URL(request.url).searchParams.get("before")) || Number.MAX_SAFE_INTEGER;
    const { results } = await database().prepare(`
      SELECT m.id, m.body, m.color, m.category, m.created_at AS createdAt,
        substr(u.display_name, 1, 24) AS name, m.user_id = ? AS mine,
        (SELECT COUNT(*) FROM wall_reactions r WHERE r.message_id = m.id) AS reactions,
        EXISTS(SELECT 1 FROM wall_reactions r WHERE r.message_id = m.id AND r.user_id = ?) AS reacted
      FROM wall_messages m JOIN users u ON u.id = m.user_id
      WHERE m.id < ? AND m.admin_hidden = 0
        AND NOT EXISTS(SELECT 1 FROM wall_reports r WHERE r.message_id = m.id AND r.user_id = ?)
        AND (SELECT COUNT(*) FROM wall_reports r WHERE r.message_id = m.id AND r.reviewed = 0) < 3
      ORDER BY m.id DESC LIMIT 13
    `).bind(viewerId, viewerId, before, viewerId).all();
    const items = results.slice(0, 12);
    return Response.json({ items, nextCursor: results.length > 12 ? items[11].id : null }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const { user } = await requireSession(request);
    const payload = await request.json() as Record<string, unknown>;
    const db = database();
    if (payload.action === "create") {
      const body = typeof payload.body === "string" ? payload.body.trim() : "";
      if (!body || Array.from(body).length > 160) return Response.json({ error: "留言请输入 1～160 个字" }, { status: 400 });
      if (!/^[a-f0-9-]{36}$/i.test(String(payload.requestId))) return Response.json({ error: "请刷新后重试" }, { status: 400 });
      const existing = await db.prepare("SELECT id FROM wall_messages WHERE request_id = ? AND user_id = ?").bind(payload.requestId, user.id).first();
      if (existing) return Response.json({ ok: true, id: existing.id });
      if (!["yellow", "pink", "blue", "green"].includes(String(payload.color)) || !["today", "wish", "cheer"].includes(String(payload.category))) return Response.json({ error: "请选择贴纸颜色和主题" }, { status: 400 });
      await enforceRateLimit(request, `wall-create:${user.id}`, { limit: 5, windowSeconds: 3600 });
      const result = await db.prepare("INSERT INTO wall_messages(request_id, user_id, body, color, category, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(request_id) DO NOTHING")
        .bind(payload.requestId, user.id, body, payload.color, payload.category, Date.now()).run();
      return Response.json({ ok: true, id: result.meta.last_row_id });
    }
    const id = Number(payload.id);
    if (!Number.isSafeInteger(id) || id <= 0) return Response.json({ error: "留言编号无效" }, { status: 400 });
    await enforceRateLimit(request, `wall-action:${user.id}`, { limit: 120, windowSeconds: 600 });
    if (payload.action === "delete") {
      const result = await db.prepare("DELETE FROM wall_messages WHERE id = ? AND user_id = ?").bind(id, user.id).run();
      if (!result.meta.changes) return Response.json({ error: "留言已删除或不属于你" }, { status: 404 });
    } else if (payload.action === "react" && typeof payload.reacted === "boolean") {
      if (payload.reacted) {
        await db.prepare("INSERT INTO wall_reactions(message_id, user_id) SELECT id, ? FROM wall_messages WHERE id = ? ON CONFLICT DO NOTHING").bind(user.id, id).run();
      } else {
        await db.prepare("DELETE FROM wall_reactions WHERE message_id = ? AND user_id = ?").bind(id, user.id).run();
      }
      const state = await db.prepare("SELECT COUNT(*) AS reactions, EXISTS(SELECT 1 FROM wall_reactions WHERE message_id = ? AND user_id = ?) AS reacted FROM wall_reactions WHERE message_id = ?").bind(id, user.id, id).first();
      return Response.json({ ok: true, ...state });
    } else if (payload.action === "report") {
      await db.prepare("INSERT INTO wall_reports(message_id, user_id, created_at) SELECT id, ?, ? FROM wall_messages WHERE id = ? AND user_id <> ? ON CONFLICT DO NOTHING").bind(user.id, Date.now(), id, user.id).run();
    } else return Response.json({ error: "操作无效" }, { status: 400 });
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
