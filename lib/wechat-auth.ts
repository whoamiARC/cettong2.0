import { createHash, createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { runtimeEnv, requiredSecret } from "./runtime";

export type WechatCodePurpose = "login" | "recovery";

const CODE_TTL_MS = 10 * 60 * 1000;
const CHALLENGE_TTL_MS = 10 * 60 * 1000;

function hmacHex(secret: string, value: string) {
  return createHmac("sha256", secret).update(value).digest("hex");
}

export function hashWechatOpenId(openid: string) {
  return hmacHex(requiredSecret("WECHAT_IDENTITY_PEPPER"), openid.trim());
}

export function normalizeWechatCode(value: unknown) {
  return typeof value === "string" ? value.replace(/\D/g, "").slice(0, 6) : "";
}

function hashWechatCode(code: string) {
  return hmacHex(requiredSecret("WECHAT_CODE_PEPPER"), code);
}

function hashWechatChallenge(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function verifyWechatSignature(signature: string, timestamp: string, nonce: string) {
  if (!signature || !timestamp || !nonce) return false;
  const expected = createHash("sha1")
    .update([requiredSecret("WECHAT_CALLBACK_TOKEN"), timestamp, nonce].sort().join(""))
    .digest("hex");
  const actualBytes = Buffer.from(signature);
  const expectedBytes = Buffer.from(expected);
  return actualBytes.length === expectedBytes.length && timingSafeEqual(actualBytes, expectedBytes);
}

export function readWechatXmlField(xml: string, field: string) {
  const escaped = field.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = xml.match(new RegExp(`<${escaped}><!\\[CDATA\\[([\\s\\S]*?)\\]\\]><\\/${escaped}>`, "i"))
    ?? xml.match(new RegExp(`<${escaped}>([\\s\\S]*?)<\\/${escaped}>`, "i"));
  return match?.[1]?.trim() ?? "";
}

function xmlCdata(value: string) {
  return value.replaceAll("]]>", "]]]]><![CDATA[>");
}

export function wechatTextReply(toUser: string, fromUser: string, content: string) {
  return `<xml>
<ToUserName><![CDATA[${xmlCdata(toUser)}]]></ToUserName>
<FromUserName><![CDATA[${xmlCdata(fromUser)}]]></FromUserName>
<CreateTime>${Math.floor(Date.now() / 1000)}</CreateTime>
<MsgType><![CDATA[text]]></MsgType>
<Content><![CDATA[${xmlCdata(content)}]]></Content>
</xml>`;
}

export async function setWechatFollower(openidHash: string, subscribed: boolean) {
  const d1 = runtimeEnv().DB;
  if (!d1) throw new Error("D1 binding DB is unavailable");
  const now = Date.now();
  await d1.prepare(`
    INSERT INTO wechat_followers (openid_hash, subscribed, followed_at, updated_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(openid_hash) DO UPDATE SET
      subscribed = excluded.subscribed,
      followed_at = CASE WHEN excluded.subscribed = 1 THEN excluded.followed_at ELSE wechat_followers.followed_at END,
      updated_at = excluded.updated_at
  `).bind(openidHash, subscribed ? 1 : 0, now, now).run();
  if (!subscribed) {
    await d1.prepare("UPDATE wechat_auth_codes SET consumed_at = ? WHERE openid_hash = ? AND consumed_at IS NULL")
      .bind(now, openidHash).run();
    await d1.prepare("UPDATE wechat_auth_challenges SET consumed_at = ? WHERE openid_hash = ? AND consumed_at IS NULL")
      .bind(now, openidHash).run();
  }
}

export async function issueWechatCode(openidHash: string, purpose: WechatCodePurpose) {
  const d1 = runtimeEnv().DB;
  if (!d1) throw new Error("D1 binding DB is unavailable");
  const now = Date.now();
  await setWechatFollower(openidHash, true);
  await d1.prepare("UPDATE wechat_auth_codes SET consumed_at = ? WHERE openid_hash = ? AND purpose = ? AND consumed_at IS NULL")
    .bind(now, openidHash, purpose).run();

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = String(randomInt(100000, 1000000));
    try {
      await d1.prepare(`
        INSERT INTO wechat_auth_codes (id, openid_hash, code_hash, purpose, expires_at, consumed_at, created_at)
        VALUES (?, ?, ?, ?, ?, NULL, ?)
      `).bind(randomUUID(), openidHash, hashWechatCode(code), purpose, now + CODE_TTL_MS, now).run();
      return code;
    } catch (error) {
      if (attempt === 4) throw error;
    }
  }
  throw new Error("Unable to issue a unique WeChat code");
}

export async function consumeWechatCode(value: unknown, purpose: WechatCodePurpose) {
  const code = normalizeWechatCode(value);
  if (code.length !== 6) return null;
  const d1 = runtimeEnv().DB;
  if (!d1) throw new Error("D1 binding DB is unavailable");
  const now = Date.now();
  const row = await d1.prepare(`
    SELECT c.id, c.openid_hash
    FROM wechat_auth_codes c
    INNER JOIN wechat_followers f ON f.openid_hash = c.openid_hash
    WHERE c.code_hash = ? AND c.purpose = ? AND c.consumed_at IS NULL
      AND c.expires_at > ? AND f.subscribed = 1
    LIMIT 1
  `).bind(hashWechatCode(code), purpose, now).first<{ id: string; openid_hash: string }>();
  if (!row) return null;
  const consumed = await d1.prepare(`
    UPDATE wechat_auth_codes SET consumed_at = ?
    WHERE id = ? AND consumed_at IS NULL AND expires_at > ?
      AND EXISTS (
        SELECT 1 FROM wechat_followers f
        WHERE f.openid_hash = wechat_auth_codes.openid_hash AND f.subscribed = 1
      )
    RETURNING id
  `).bind(now, row.id, now).first<{ id: string }>();
  return consumed ? { openidHash: row.openid_hash } : null;
}

export async function issueWechatSetupChallenge(openidHash: string, userId: string | null) {
  const d1 = runtimeEnv().DB;
  if (!d1) throw new Error("D1 binding DB is unavailable");
  const now = Date.now();
  const token = randomBytes(32).toString("base64url");
  await d1.batch([
    d1.prepare("UPDATE wechat_auth_challenges SET consumed_at = ? WHERE openid_hash = ? AND purpose = 'setup' AND consumed_at IS NULL")
      .bind(now, openidHash),
    d1.prepare(`
      INSERT INTO wechat_auth_challenges (token_hash, openid_hash, user_id, purpose, expires_at, consumed_at, created_at)
      VALUES (?, ?, ?, 'setup', ?, NULL, ?)
    `).bind(hashWechatChallenge(token), openidHash, userId, now + CHALLENGE_TTL_MS, now),
  ]);
  return token;
}

export async function consumeWechatSetupChallenge(value: unknown) {
  const token = typeof value === "string" ? value.trim() : "";
  if (!token || token.length > 128) return null;
  const d1 = runtimeEnv().DB;
  if (!d1) throw new Error("D1 binding DB is unavailable");
  const now = Date.now();
  const row = await d1.prepare(`
    SELECT c.token_hash, c.openid_hash, c.user_id
    FROM wechat_auth_challenges c
    INNER JOIN wechat_followers f ON f.openid_hash = c.openid_hash
    WHERE c.token_hash = ? AND c.purpose = 'setup' AND c.consumed_at IS NULL
      AND c.expires_at > ? AND f.subscribed = 1
    LIMIT 1
  `).bind(hashWechatChallenge(token), now).first<{ token_hash: string; openid_hash: string; user_id: string | null }>();
  if (!row) return null;
  const consumed = await d1.prepare(`
    UPDATE wechat_auth_challenges SET consumed_at = ?
    WHERE token_hash = ? AND consumed_at IS NULL AND expires_at > ?
      AND EXISTS (
        SELECT 1 FROM wechat_followers f
        WHERE f.openid_hash = wechat_auth_challenges.openid_hash AND f.subscribed = 1
      )
    RETURNING token_hash
  `).bind(now, row.token_hash, now).first<{ token_hash: string }>();
  return consumed ? { openidHash: row.openid_hash, userId: row.user_id } : null;
}
