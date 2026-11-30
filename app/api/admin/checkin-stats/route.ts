import { rejectUnauthorizedAdmin } from "@/lib/admin-auth";
import { jsonError } from "@/lib/auth";
import { getCheckinStats } from "@/lib/checkin-stats";

export async function GET(request: Request) {
  try {
    const denied = await rejectUnauthorizedAdmin(request);
    if (denied) return denied;
    return Response.json(await getCheckinStats(), { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
