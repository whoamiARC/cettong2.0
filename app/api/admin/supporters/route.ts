import { jsonError } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/request-security";
import { rejectUnauthorizedAdmin } from "@/lib/admin-auth";
import { addManualSupporter, deleteSupporter, listAllSupporters, syncAfdianSupporters, updateSupporter, type SupporterStatus } from "@/lib/supporters";

export async function GET(request: Request) {
  try {
    const denied = await rejectUnauthorizedAdmin(request);
    if (denied) return denied;
    return Response.json({ items: await listAllSupporters() }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}

type Action =
  | { action: "sync" }
  | { action: "add"; name?: string; message?: string }
  | { action: "update"; id: string; status?: SupporterStatus; name?: string; message?: string }
  | { action: "delete"; id: string };

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const denied = await rejectUnauthorizedAdmin(request);
    if (denied) return denied;
    const body = await request.json() as Action;
    if (body.action === "sync") {
      try {
        return Response.json({ ok: true, ...(await syncAfdianSupporters()) });
      } catch (error) {
        return Response.json({ error: error instanceof Error ? error.message : "同步失败" }, { status: 502 });
      }
    }
    if (body.action === "add") await addManualSupporter(body);
    else if (body.action === "update" && body.id) await updateSupporter(body.id, body);
    else if (body.action === "delete" && body.id) await deleteSupporter(body.id);
    else return Response.json({ error: "未知操作" }, { status: 400 });
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
