import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { exchangeOauthCode } from "@/lib/afdian";
import { createSession, getCookie, jsonError, sessionCookie } from "@/lib/auth";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    const expectedState = getCookie(request, "cettong_oauth_state");
    if (!code || !state || !expectedState || state !== expectedState) {
      return Response.json({ error: "爱发电授权状态校验失败，请重新登录" }, { status: 400 });
    }

    const profile = await exchangeOauthCode(url.origin, code);
    const db = getDb();
    const now = new Date();
    const [existing] = await db.select().from(users).where(eq(users.afdianUserId, profile.user_id)).limit(1);
    let user = existing;
    if (existing) {
      [user] = await db.update(users).set({
        afdianPrivateId: profile.user_private_id ?? existing.afdianPrivateId,
        displayName: profile.name?.trim() || existing.displayName,
        avatarUrl: profile.avatar || existing.avatarUrl,
        updatedAt: now,
      }).where(eq(users.id, existing.id)).returning();
    } else {
      [user] = await db.insert(users).values({
        id: randomUUID(),
        afdianUserId: profile.user_id,
        afdianPrivateId: profile.user_private_id ?? null,
        displayName: profile.name?.trim() || "CET通同学",
        avatarUrl: profile.avatar ?? null,
        createdAt: now,
        updatedAt: now,
      }).returning();
    }

    const session = await createSession(user.id);
    const response = Response.redirect(`${url.origin}/?login=success`, 302);
    response.headers.append("set-cookie", sessionCookie(session.token, session.expiresAt, request));
    response.headers.append("set-cookie", "cettong_oauth_state=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0");
    return response;
  } catch (error) {
    return jsonError(error);
  }
}
