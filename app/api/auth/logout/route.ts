import { clearSessionCookie, deleteSession, jsonError } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/request-security";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await deleteSession(request);
    return new Response(null, { status: 204, headers: { "set-cookie": clearSessionCookie(request) } });
  } catch (error) {
    return jsonError(error);
  }
}
