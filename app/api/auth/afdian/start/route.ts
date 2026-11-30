import { randomBytes } from "node:crypto";
import { buildOauthAuthorizeUrl } from "@/lib/afdian";
import { jsonError } from "@/lib/auth";

export async function GET(request: Request) {
  try {
    const state = randomBytes(24).toString("base64url");
    const origin = new URL(request.url).origin;
    const response = Response.redirect(buildOauthAuthorizeUrl(origin, state), 302);
    response.headers.append("set-cookie", `cettong_oauth_state=${state}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`);
    return response;
  } catch (error) {
    return jsonError(error);
  }
}
