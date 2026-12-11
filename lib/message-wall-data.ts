import { runtimeEnv } from "./runtime";

export type WallNote = {
  id: number;
  body: string;
  color: string;
  category: string;
  createdAt: number;
  name: string;
  mine: number;
  reacted: number;
  reactions: number;
};

export type WallPage = { items: WallNote[]; nextCursor: number | null; nextPage?: string | null };
export type WallSnapshot = { viewerId: string | null; data: WallPage };

export async function readMessageWallPage({
  viewerId = "",
  before = Number.MAX_SAFE_INTEGER,
  popular = false,
  cursor = [Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER],
}: { viewerId?: string; before?: number; popular?: boolean; cursor?: number[] } = {}): Promise<WallPage> {
  const db = runtimeEnv().DB;
  if (!db) throw new Error("数据库暂不可用");
  const reactionCount = "(SELECT COUNT(*) FROM wall_reactions r WHERE r.message_id = m.id)";
  const { results } = await db.prepare(`
    WITH visible AS (
      SELECT m.id, ${popular ? reactionCount : "0"} AS ranking
      FROM wall_messages m JOIN users u ON u.id = m.user_id
      WHERE m.id < ? AND m.admin_hidden = 0
        AND NOT EXISTS(SELECT 1 FROM wall_reports r WHERE r.message_id = m.id AND r.user_id = ?)
        AND NOT EXISTS(SELECT 1 FROM wall_reports r WHERE r.message_id = m.id AND r.reviewed = 0 LIMIT 1 OFFSET 2)
    ), page AS (
      SELECT id, ranking FROM visible
      ${popular ? "WHERE (ranking, id) < (?, ?) ORDER BY ranking DESC, id DESC" : "ORDER BY id DESC"}
      LIMIT 13
    )
    SELECT m.id, m.body, m.color, m.category, m.created_at AS createdAt,
      substr(u.display_name, 1, 24) AS name, m.user_id = ? AS mine,
      ${popular ? "page.ranking" : reactionCount} AS reactions,
      EXISTS(SELECT 1 FROM wall_reactions r WHERE r.message_id = m.id AND r.user_id = ?) AS reacted
    FROM page JOIN wall_messages m ON m.id = page.id JOIN users u ON u.id = m.user_id
    ORDER BY page.ranking DESC, m.id DESC
  `).bind(before, viewerId, ...(popular ? cursor : []), viewerId, viewerId).all<WallNote>();
  const last = results[12] ? results[11] : null;
  return {
    items: results.slice(0, 12),
    nextCursor: last?.id ?? null,
    ...(popular ? { nextPage: last ? `${last.reactions}:${last.id}` : null } : {}),
  };
}
