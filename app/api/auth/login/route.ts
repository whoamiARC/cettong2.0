import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { accountCredentials, usernameCredentials } from "@/db/schema";
import { createSession, getCurrentUser, jsonError, sessionCookie } from "@/lib/auth";
import { normalizeEmail, normalizeUsername, validatePassword, verifyPassword } from "@/lib/password";
import { assertSameOrigin, enforceRateLimit } from "@/lib/request-security";

async function findCredential(identifier: string) {
  const isLegacyEmail = identifier.includes("@");
  const query = async () => {
    if (isLegacyEmail) {
      const [credential] = await getDb().select({ userId: accountCredentials.userId, passwordHash: accountCredentials.passwordHash })
        .from(accountCredentials).where(eq(accountCredentials.emailNormalized, normalizeEmail(identifier))).limit(1);
      return credential ?? null;
    }
    const [credential] = await getDb().select({ userId: usernameCredentials.userId, passwordHash: usernameCredentials.passwordHash })
      .from(usernameCredentials).where(eq(usernameCredentials.usernameNormalized, normalizeUsername(identifier))).limit(1);
    return credential ?? null;
  };
  try {
    return await query();
  } catch (error) {
    // D1 can occasionally return a transient read failure. One immediate
    // retry keeps a temporary edge/database hiccup out of the login flow.
    console.warn("Credential lookup failed once; retrying", error);
    return query();
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await enforceRateLimit(request, "auth-login", { limit: 12, windowSeconds: 600 });
    const body = await request.json() as { identifier?: unknown; email?: unknown; password?: unknown };
    const identifier = typeof (body.identifier ?? body.email) === "string" ? String(body.identifier ?? body.email).normalize("NFKC").trim() : "";
    if (!identifier || identifier.length > 160) return Response.json({ error: "请输入用户名或原邮箱" }, { status: 400 });
    const passwordError = validatePassword(body.password);
    if (passwordError) return Response.json({ error: passwordError }, { status: 400 });

    const credential = await findCredential(identifier);
    if (!credential || !await verifyPassword(body.password as string, credential.passwordHash)) {
      return Response.json({ error: "用户名、原邮箱或密码不正确" }, { status: 401 });
    }
    const session = await createSession(credential.userId);
    const current = await getCurrentUser(request, session.token);
    return Response.json({ current }, { headers: { "set-cookie": sessionCookie(session.token, session.expiresAt, request) } });
  } catch (error) {
    return jsonError(error);
  }
}
