import { getCookie, jsonError } from "@/lib/auth";
import { recordCheckinEvent } from "@/lib/checkin-stats";
import { PRESENCE_COOKIE, isPresenceVisitorId } from "@/lib/presence-cookie";
import { assertSameOrigin } from "@/lib/request-security";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const event = new URL(request.url).searchParams.get("event");
    if (event !== "view" && event !== "click") return new Response(null, { status: 400 });
    const visitorId = getCookie(request, PRESENCE_COOKIE);
    // New visitors receive this cookie from the homepage's first presence update.
    if (!isPresenceVisitorId(visitorId)) return new Response(null, { status: 409 });
    await recordCheckinEvent(visitorId, event);
    return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
