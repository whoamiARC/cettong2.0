import { randomBytes, timingSafeEqual } from "node:crypto";

const PASSWORD_ITERATIONS = 100_000;
const encoder = new TextEncoder();

function toBase64Url(bytes: Uint8Array) {
  return Buffer.from(bytes).toString("base64url");
}

async function derivePassword(password: string, salt: Uint8Array, iterations: number) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new Uint8Array(salt), iterations }, key, 256);
  return new Uint8Array(bits);
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const derived = await derivePassword(password, salt, PASSWORD_ITERATIONS);
  return `pbkdf2-sha256$${PASSWORD_ITERATIONS}$${toBase64Url(salt)}$${toBase64Url(derived)}`;
}

export async function verifyPassword(password: string, storedHash: string) {
  const [algorithm, iterationsText, saltText, expectedText] = storedHash.split("$");
  const iterations = Number(iterationsText);
  if (algorithm !== "pbkdf2-sha256" || !Number.isSafeInteger(iterations) || iterations < 100_000 || !saltText || !expectedText) return false;
  const actual = await derivePassword(password, Buffer.from(saltText, "base64url"), iterations);
  const expected = Buffer.from(expectedText, "base64url");
  return actual.length === expected.length && timingSafeEqual(Buffer.from(actual), expected);
}

export function normalizeEmail(value: unknown) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

export function normalizeUsername(value: unknown) {
  return typeof value === "string" ? value.normalize("NFKC").trim().toLowerCase() : "";
}

export function displayUsername(value: unknown) {
  return typeof value === "string" ? value.normalize("NFKC").trim() : "";
}

const RESERVED_USERNAMES = new Set(["admin", "administrator", "root", "system", "support", "客服", "官方", "cettong", "cet通", "yuzero", "yuzeroaccount", "煜零", "煜零账号", "煜零科技", "煜零科技账号", "煜零科技统一账号"]);

export function validateUsername(value: unknown) {
  const username = displayUsername(value);
  const normalized = normalizeUsername(username);
  if (!username) return "请输入用户名";
  if (![...username].length || [...username].length < 2 || [...username].length > 20) return "用户名需要 2–20 个字符";
  if (!/^[\p{Script=Han}A-Za-z0-9_]+$/u.test(username)) return "用户名只能包含中文、字母、数字和下划线";
  if (RESERVED_USERNAMES.has(normalized)) return "这个用户名不能使用，请换一个";
  return null;
}

export function validatePassword(password: unknown) {
  if (typeof password !== "string" || password.length < 8 || password.length > 128) return "密码需要 8–128 个字符";
  return null;
}

export function validateCredentials(email: string, password: unknown) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 160) return "请输入有效的邮箱地址";
  return validatePassword(password);
}
