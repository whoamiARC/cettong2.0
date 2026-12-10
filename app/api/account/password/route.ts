import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { accountCredentials, sessions, usernameCredentials } from "@/db/schema";
import { clearSessionCookie, jsonError, requireSession } from "@/lib/auth";
import { hashPassword, validatePassword, verifyPassword } from "@/lib/password";
import { assertSameOrigin, enforceRateLimit } from "@/lib/request-security";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const { user } = await requireSession(request);
    await enforceRateLimit(request, `account-password-v1:${user.id}`, { limit: 5, windowSeconds: 900 });
    const body = await request.json() as { currentPassword?: unknown; newPassword?: unknown };
    const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
    const passwordError = validatePassword(body.newPassword);
    if (passwordError) return Response.json({ error: passwordError }, { status: 400 });
    if (currentPassword === body.newPassword) return Response.json({ error: "新密码不能与当前密码相同" }, { status: 400 });

    const db = getDb();
    const [usernameCredential] = await db.select({ passwordHash: usernameCredentials.passwordHash })
      .from(usernameCredentials).where(eq(usernameCredentials.userId, user.id)).limit(1);
    const [emailCredential] = await db.select({ passwordHash: accountCredentials.passwordHash })
      .from(accountCredentials).where(eq(accountCredentials.userId, user.id)).limit(1);
    const credential = usernameCredential ?? emailCredential;
    if (!credential || !await verifyPassword(currentPassword, credential.passwordHash)) {
      return Response.json({ error: "当前密码不正确" }, { status: 401 });
    }

    const passwordHash = await hashPassword(body.newPassword as string);
    const now = new Date();
    if (usernameCredential) {
      await db.batch([
        db.update(usernameCredentials).set({ passwordHash, updatedAt: now }).where(eq(usernameCredentials.userId, user.id)),
        db.delete(sessions).where(eq(sessions.userId, user.id)),
      ]);
    } else {
      await db.batch([
        db.update(accountCredentials).set({ passwordHash, updatedAt: now }).where(eq(accountCredentials.userId, user.id)),
        db.delete(sessions).where(eq(sessions.userId, user.id)),
      ]);
    }
    return Response.json({ changed: true }, { headers: { "set-cookie": clearSessionCookie(request) } });
  } catch (error) {
    return jsonError(error);
  }
}
