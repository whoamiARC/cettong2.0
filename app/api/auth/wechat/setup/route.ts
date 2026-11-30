import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { accountCredentials, sessions, usernameCredentials, users, wechatIdentities } from "@/db/schema";
import { createSession, getCurrentUser, jsonError, sessionCookie } from "@/lib/auth";
import { displayUsername, hashPassword, normalizeUsername, validatePassword, validateUsername } from "@/lib/password";
import { PLATFORM_ACCOUNT } from "@/lib/platform-account";
import { assertSameOrigin, enforceRateLimit } from "@/lib/request-security";
import { consumeWechatSetupChallenge, issueWechatSetupChallenge } from "@/lib/wechat-auth";

function isUniqueConflict(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return /unique|constraint/i.test(message);
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await enforceRateLimit(request, "auth-wechat-setup-v1", { limit: 10, windowSeconds: 600 });
    const body = await request.json() as { setupToken?: unknown; username?: unknown; password?: unknown; acceptedTerms?: unknown };
    if (body.acceptedTerms !== true) return Response.json({ error: "请先同意用户协议与隐私政策" }, { status: 400 });
    const usernameError = validateUsername(body.username);
    if (usernameError) return Response.json({ error: usernameError }, { status: 400 });
    const passwordError = validatePassword(body.password);
    if (passwordError) return Response.json({ error: passwordError }, { status: 400 });

    const username = displayUsername(body.username);
    const usernameNormalized = normalizeUsername(username);
    const db = getDb();
    const [existingUsername] = await db.select({ userId: usernameCredentials.userId }).from(usernameCredentials)
      .where(eq(usernameCredentials.usernameNormalized, usernameNormalized)).limit(1);
    if (existingUsername) return Response.json({ error: "这个用户名已经被使用，请换一个" }, { status: 409 });

    const verified = await consumeWechatSetupChallenge(body.setupToken);
    if (!verified) return Response.json({ error: `设置凭证无效或已过期，请在公众号重新获取“${PLATFORM_ACCOUNT.loginCommand}”` }, { status: 400 });

    const [linked] = await db.select().from(wechatIdentities)
      .where(eq(wechatIdentities.openidHash, verified.openidHash)).limit(1);
    if (verified.userId && linked && verified.userId !== linked.userId) {
      return Response.json({ error: "公众号身份绑定状态异常，请重新获取验证码后再试" }, { status: 409 });
    }
    const userId = verified.userId ?? linked?.userId ?? randomUUID();
    const [existingUsernameCredential] = await db.select({ userId: usernameCredentials.userId }).from(usernameCredentials)
      .where(eq(usernameCredentials.userId, userId)).limit(1);
    const [existingEmailCredential] = await db.select({ userId: accountCredentials.userId }).from(accountCredentials)
      .where(eq(accountCredentials.userId, userId)).limit(1);
    if (existingUsernameCredential || existingEmailCredential) {
      return Response.json({ error: "这个微信已经完成注册，请直接使用账号密码或重新获取验证码登录" }, { status: 409 });
    }

    const now = new Date();
    const passwordHash = await hashPassword(body.password as string);
    const created = !verified.userId && !linked;
    try {
      if (created) {
        await db.batch([
          db.insert(users).values({ id: userId, displayName: username, createdAt: now, updatedAt: now }),
          db.insert(usernameCredentials).values({ userId, username, usernameNormalized, passwordHash, createdAt: now, updatedAt: now }),
          db.insert(wechatIdentities).values({ userId, openidHash: verified.openidHash, createdAt: now }),
        ]);
      } else {
        await db.batch([
          db.insert(usernameCredentials).values({ userId, username, usernameNormalized, passwordHash, createdAt: now, updatedAt: now }),
          db.update(users).set({ displayName: username, updatedAt: now }).where(eq(users.id, userId)),
          db.delete(sessions).where(eq(sessions.userId, userId)),
        ]);
      }
    } catch (error) {
      if (isUniqueConflict(error)) {
        const setupToken = await issueWechatSetupChallenge(verified.openidHash, created ? null : userId);
        return Response.json({ error: "这个用户名刚刚被使用了，请换一个", setupToken }, { status: 409 });
      }
      throw error;
    }

    const session = await createSession(userId);
    const current = await getCurrentUser(request, session.token);
    return Response.json({ current, created, username }, {
      status: created ? 201 : 200,
      headers: { "set-cookie": sessionCookie(session.token, session.expiresAt, request) },
    });
  } catch (error) {
    return jsonError(error);
  }
}
