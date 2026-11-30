import { getCookie, jsonError } from "@/lib/auth";
import { recordHomepageEvent } from "@/lib/homepage-stats";
import { PRESENCE_COOKIE, isPresenceVisitorId } from "@/lib/presence-cookie";
import { assertSameOrigin } from "@/lib/request-security";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const event = new URL(request.url).searchParams.get("event");
    if (event !== "support_view" && event !== "support_click" && event !== "qq_copy") {
      return new Response(null, { status: 400 });
    }
    const visitorId = getCookie(request, PRESENCE_COOKIE);
    if (!isPresenceVisitorId(visitorId)) return new Response(null, { status: 409 });
    await recordHomepageEvent(visitorId, event);
    return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
