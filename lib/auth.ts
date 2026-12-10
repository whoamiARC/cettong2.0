import { createHash, randomBytes } from "node:crypto";
import { and, desc, eq, gt } from "drizzle-orm";
import { getDb } from "@/db";
import { accountCredentials, materials, memberships, sessions, usernameCredentials, users, wechatIdentities } from "@/db/schema";
import { PLATFORM_ACCOUNT } from "@/lib/platform-account";

export const SESSION_COOKIE = "cettong_session";
const SESSION_DAYS = 30;

function sha256(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function activeSession(token: string) {
  return and(eq(sessions.id, sha256(token)), gt(sessions.expiresAt, new Date()));
}

export function getCookie(request: Request, name: string) {
  const cookie = request.headers.get("cookie") ?? "";
  for (const part of cookie.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

function secureCookieAttribute(request?: Request) {
  if (!request) return "; Secure";
  const url = new URL(request.url);
  const productionHost = url.hostname === "cettong.com" || url.hostname === "www.cettong.com";
  return productionHost || url.protocol === "https:" ? "; Secure" : "";
}

export function sessionCookie(token: string, expiresAt: Date, request?: Request) {
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly${secureCookieAttribute(request)}; SameSite=Lax; Expires=${expiresAt.toUTCString()}`;
}

export function clearSessionCookie(request?: Request) {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly${secureCookieAttribute(request)}; SameSite=Lax; Max-Age=0`;
}

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_DAYS * 86400000);
  await getDb().insert(sessions).values({
    id: sha256(token),
    userId,
    createdAt: now,
    expiresAt,
  });
  return { token, expiresAt };
}

export async function deleteSession(request: Request) {
  const token = getCookie(request, SESSION_COOKIE);
  if (token) await getDb().delete(sessions).where(eq(sessions.id, sha256(token)));
}

export async function getSessionUser(request: Request, explicitToken?: string) {
  const token = explicitToken ?? getCookie(request, SESSION_COOKIE);
  if (!token) return null;
  const [session] = await getDb().select({ user: users }).from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(activeSession(token)).limit(1);
  return session?.user ?? null;
}

export async function getCurrentUser(request: Request, explicitToken?: string) {
  const now = new Date();
  const user = await getSessionUser(request, explicitToken);
  if (!user) return null;
  const db = getDb();
  const [[membership], [emailCredential], [usernameCredential], [wechatIdentity]] = await db.batch([
    db.select().from(memberships)
      .where(and(eq(memberships.userId, user.id), eq(memberships.status, "active"), gt(memberships.expiresAt, now)))
      .orderBy(desc(memberships.expiresAt)).limit(1),
    db.select({ userId: accountCredentials.userId, email: accountCredentials.emailNormalized }).from(accountCredentials)
      .where(eq(accountCredentials.userId, user.id)).limit(1),
    db.select({ userId: usernameCredentials.userId, username: usernameCredentials.username }).from(usernameCredentials)
      .where(eq(usernameCredentials.userId, user.id)).limit(1),
    db.select({ userId: wechatIdentities.userId }).from(wechatIdentities)
      .where(eq(wechatIdentities.userId, user.id)).limit(1),
  ]);
  return {
    user,
    membership: membership ?? null,
    isMember: Boolean(membership),
    hasPassword: Boolean(usernameCredential || emailCredential),
    wechatLinked: Boolean(wechatIdentity),
    username: usernameCredential?.username ?? null,
    credentialKind: usernameCredential ? "username" as const : emailCredential ? "email" as const : null,
    loginIdentifier: usernameCredential?.username ?? emailCredential?.email ?? null,
  };
}

function loginRequired() {
  return new Response(JSON.stringify({ error: `请先注册或登录${PLATFORM_ACCOUNT.name}` }), { status: 401, headers: { "content-type": "application/json" } });
}

export async function requireMaterialSession(request: Request, materialId: string) {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token) throw loginRequired();
  const [result] = await getDb().select({ userId: users.id, material: materials }).from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .leftJoin(materials, eq(materials.id, materialId))
    .where(activeSession(token)).limit(1);
  if (!result) throw loginRequired();
  return result;
}

export async function requireSession(request: Request) {
  const user = await getSessionUser(request);
  if (!user) throw loginRequired();
  return { user };
}

export async function requireUser(request: Request) {
  const current = await getCurrentUser(request);
  if (!current) throw loginRequired();
  return current;
}

export async function requireMember(request: Request) {
  const current = await requireUser(request);
  if (!current.isMember) throw new Response(JSON.stringify({ error: "该功能需要 CET通会员" }), { status: 403, headers: { "content-type": "application/json" } });
  return current;
}

export function jsonError(error: unknown) {
  if (error instanceof Response) return error;
  // Drizzle can wrap the D1 error in a cause. Keep the public response generic.
  let cause = error;
  for (let depth = 0; depth < 5 && cause instanceof Error; depth++, cause = cause.cause) {
    if (/exceeded D1.s free tier daily row (?:read|write) limit/i.test(cause.message)) {
      const now = Date.now();
      const retrySeconds = Math.ceil((86_400_000 - now % 86_400_000) / 1000);
      return Response.json({ error: "数据库今日额度已用完，请在北京时间上午八点后重试。" },
        { status: 503, headers: { "retry-after": String(retrySeconds), "cache-control": "no-store" } });
    }
  }
  console.error("Unhandled API error", error);
  return Response.json({ error: "服务暂时开小差，请稍后重试" }, { status: 500 });
}
