import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { accountCredentials, sessions, usernameCredentials, wechatIdentities } from "@/db/schema";
import { createSession, getCurrentUser, jsonError, requireUser, sessionCookie } from "@/lib/auth";
import { hashPassword, validatePassword } from "@/lib/password";
import { PLATFORM_ACCOUNT } from "@/lib/platform-account";
import { assertSameOrigin, enforceRateLimit } from "@/lib/request-security";
import { consumeWechatCode, issueWechatSetupChallenge } from "@/lib/wechat-auth";

type Intent = "login" | "bind" | "recover";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const body = await request.json() as { code?: unknown; intent?: unknown; newPassword?: unknown };
    const intent: Intent = body.intent === "bind" || body.intent === "recover" ? body.intent : "login";
    const passwordError = intent === "recover" ? validatePassword(body.newPassword) : null;
    if (passwordError) return Response.json({ error: passwordError }, { status: 400 });
    await enforceRateLimit(request, `auth-wechat-${intent}-v2`, { limit: 12, windowSeconds: 600 });

    const verified = await consumeWechatCode(body.code, intent === "recover" ? "recovery" : "login");
    if (!verified) return Response.json({ error: `${PLATFORM_ACCOUNT.shortName}验证码无效、已使用或已过期，请在公众号重新获取` }, { status: 400 });

    const db = getDb();
    const [linked] = await db.select().from(wechatIdentities)
      .where(eq(wechatIdentities.openidHash, verified.openidHash)).limit(1);

    if (intent === "bind") {
      const { user } = await requireUser(request);
      if (linked && linked.userId !== user.id) return Response.json({ error: `这个微信已经绑定了另一个${PLATFORM_ACCOUNT.name}` }, { status: 409 });
      const [currentBinding] = await db.select().from(wechatIdentities)
        .where(eq(wechatIdentities.userId, user.id)).limit(1);
      if (currentBinding && currentBinding.openidHash !== verified.openidHash) {
        return Response.json({ error: "当前账号已经绑定了其他微信" }, { status: 409 });
      }
      if (!linked && !currentBinding) {
        await db.insert(wechatIdentities).values({ userId: user.id, openidHash: verified.openidHash, createdAt: new Date() });
      }
      const current = await getCurrentUser(request);
      return Response.json({ current, bound: true });
    }

    if (intent === "recover") {
      if (!linked) return Response.json({ error: `这个微信还没有绑定${PLATFORM_ACCOUNT.name}，请先使用“${PLATFORM_ACCOUNT.loginCommand}”注册` }, { status: 404 });
      const [usernameCredential] = await db.select().from(usernameCredentials)
        .where(eq(usernameCredentials.userId, linked.userId)).limit(1);
      const [emailCredential] = await db.select().from(accountCredentials)
        .where(eq(accountCredentials.userId, linked.userId)).limit(1);
      if (!usernameCredential && !emailCredential) {
        const setupToken = await issueWechatSetupChallenge(verified.openidHash, linked.userId);
        return Response.json({ requiresSetup: true, setupToken, existingAccount: true });
      }
      const passwordHash = await hashPassword(body.newPassword as string);
      const now = new Date();
      if (usernameCredential) {
        await db.batch([
          db.update(usernameCredentials).set({ passwordHash, updatedAt: now }).where(eq(usernameCredentials.userId, linked.userId)),
          db.delete(sessions).where(eq(sessions.userId, linked.userId)),
        ]);
      } else {
        await db.batch([
          db.update(accountCredentials).set({ passwordHash, updatedAt: now }).where(eq(accountCredentials.userId, linked.userId)),
          db.delete(sessions).where(eq(sessions.userId, linked.userId)),
        ]);
      }
      const session = await createSession(linked.userId);
      const current = await getCurrentUser(request, session.token);
      return Response.json({
        current,
        recovered: true,
        accountIdentifier: usernameCredential?.username ?? emailCredential?.emailNormalized ?? "",
        credentialKind: usernameCredential ? "username" : "email",
      }, { headers: { "set-cookie": sessionCookie(session.token, session.expiresAt, request) } });
    }

    if (linked) {
      const [usernameCredential] = await db.select({ userId: usernameCredentials.userId }).from(usernameCredentials)
        .where(eq(usernameCredentials.userId, linked.userId)).limit(1);
      const [emailCredential] = await db.select({ userId: accountCredentials.userId }).from(accountCredentials)
        .where(eq(accountCredentials.userId, linked.userId)).limit(1);
      if (usernameCredential || emailCredential) {
        const session = await createSession(linked.userId);
        const current = await getCurrentUser(request, session.token);
        return Response.json({ current, created: false }, { headers: { "set-cookie": sessionCookie(session.token, session.expiresAt, request) } });
      }
    }

    const setupToken = await issueWechatSetupChallenge(verified.openidHash, linked?.userId ?? null);
    return Response.json({ requiresSetup: true, setupToken, existingAccount: Boolean(linked) });
  } catch (error) {
    return jsonError(error);
  }
}
