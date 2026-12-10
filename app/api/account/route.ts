import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { accountCredentials, usernameCredentials, users, wechatIdentities } from "@/db/schema";
import { clearSessionCookie, jsonError, requireSession } from "@/lib/auth";
import { verifyPassword } from "@/lib/password";
import { assertSameOrigin, enforceRateLimit } from "@/lib/request-security";
import { consumeWechatCode } from "@/lib/wechat-auth";

export async function DELETE(request: Request) {
  try {
    assertSameOrigin(request);
    const { user } = await requireSession(request);
    await enforceRateLimit(request, `account-delete-v1:${user.id}`, { limit: 5, windowSeconds: 900 });
    const body = await request.json() as { password?: unknown; verificationCode?: unknown; confirmation?: unknown };
    if (body.confirmation !== "注销账号") {
      return Response.json({ error: "请输入“注销账号”完成确认" }, { status: 400 });
    }
    const password = typeof body.password === "string" ? body.password : "";
    const db = getDb();
    const [usernameCredential] = await db.select({ passwordHash: usernameCredentials.passwordHash })
      .from(usernameCredentials).where(eq(usernameCredentials.userId, user.id)).limit(1);
    const [emailCredential] = await db.select({ passwordHash: accountCredentials.passwordHash })
      .from(accountCredentials).where(eq(accountCredentials.userId, user.id)).limit(1);
    const credential = usernameCredential ?? emailCredential;
    if (credential) {
      if (!await verifyPassword(password, credential.passwordHash)) {
        return Response.json({ error: "当前密码不正确" }, { status: 401 });
      }
    } else {
      const verified = await consumeWechatCode(body.verificationCode, "recovery");
      const [identity] = verified ? await db.select().from(wechatIdentities)
        .where(eq(wechatIdentities.openidHash, verified.openidHash)).limit(1) : [];
      if (!identity || identity.userId !== user.id) {
        return Response.json({ error: "找回码无效、已使用或已过期" }, { status: 401 });
      }
    }

    await db.delete(users).where(eq(users.id, user.id));
    return Response.json({ deleted: true }, { headers: { "set-cookie": clearSessionCookie(request) } });
  } catch (error) {
    return jsonError(error);
  }
}
