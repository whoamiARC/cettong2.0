import { getSessionUser, jsonError } from "@/lib/auth";
import { getSpeakingCredits } from "@/lib/speaking-credits";

const headers = { "cache-control": "no-store" };

export async function GET(request: Request) {
  try {
    const viewer = await getSessionUser(request);
    const balance = viewer ? await getSpeakingCredits(viewer.id) : null;
    return Response.json({
      available: false,
      signedIn: Boolean(viewer),
      balance,
      remaining: balance ? balance.freeRemaining + balance.savedRemaining : null,
    }, { headers });
  } catch (error) {
    return jsonError(error);
  }
}

export function POST() {
  return Response.json({ error: "AI 批改包已暂停购买。" }, { status: 410, headers });
}
