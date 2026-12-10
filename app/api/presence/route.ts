import { randomUUID } from "node:crypto";
import { count, gte } from "drizzle-orm";
import { getDb } from "@/db";
import { activeLearners } from "@/db/schema";
import { getCookie, jsonError } from "@/lib/auth";
import { ACTIVE_WINDOW_MINUTES, PRESENCE_COOKIE, isPresenceVisitorId } from "@/lib/presence-cookie";
import { assertSameOrigin } from "@/lib/request-security";

const ACTIVE_WINDOW_MS = ACTIVE_WINDOW_MINUTES * 60_000;
const COOKIE_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

function presenceCookie(visitorId: string, request: Request) {
  const url = new URL(request.url);
  const productionHost = url.hostname === "cettong.com" || url.hostname === "www.cettong.com";
  const secure = productionHost || url.protocol === "https:" ? "; Secure" : "";
  return `${PRESENCE_COOKIE}=${encodeURIComponent(visitorId)}; Path=/; HttpOnly${secure}; SameSite=Lax; Max-Age=${COOKIE_MAX_AGE_SECONDS}`;
}

async function currentCount(now: number) {
  const [row] = await getDb().select({ value: count() }).from(activeLearners)
    .where(gte(activeLearners.lastSeenAt, new Date(now - ACTIVE_WINDOW_MS)));
  return row?.value ?? 0;
}

export async function GET() {
  try {
    return Response.json({ activeLearners: await currentCount(Date.now()), windowMinutes: ACTIVE_WINDOW_MINUTES }, {
      headers: { "cache-control": "no-store" },
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const now = Date.now();
    const existingVisitorId = getCookie(request, PRESENCE_COOKIE);
    const visitorId = isPresenceVisitorId(existingVisitorId)
      ? existingVisitorId
      : randomUUID();

    await getDb().insert(activeLearners).values({ visitorId, lastSeenAt: new Date(now) })
      .onConflictDoUpdate({ target: activeLearners.visitorId, set: { lastSeenAt: new Date(now) } });

    const headers = new Headers({ "cache-control": "no-store" });
    if (visitorId !== existingVisitorId) headers.set("set-cookie", presenceCookie(visitorId, request));
    if (new URL(request.url).searchParams.get("heartbeat") === "1") return new Response(null, { status: 204, headers });
    return Response.json({ activeLearners: await currentCount(now), windowMinutes: ACTIVE_WINDOW_MINUTES }, { headers });
  } catch (error) {
    return jsonError(error);
  }
}
