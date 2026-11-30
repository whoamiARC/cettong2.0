import { rejectUnauthorizedAdmin } from "@/lib/admin-auth";
import { jsonError } from "@/lib/auth";
import { getHomepageStats } from "@/lib/homepage-stats";

export async function GET(request: Request) {
  try {
    const denied = await rejectUnauthorizedAdmin(request);
    if (denied) return denied;
    return Response.json(await getHomepageStats(), { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
