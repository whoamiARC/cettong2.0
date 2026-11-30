import { jsonError } from "@/lib/auth";
import { runtimeEnv } from "@/lib/runtime";

export async function GET() {
  try {
    const db = runtimeEnv().DB;
    if (!db) throw new Error("数据库暂不可用");
    const row = await db.prepare("SELECT COUNT(*) AS total FROM users").first<{ total: number }>();
    return Response.json({ registeredUsers: row?.total ?? 0 }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
