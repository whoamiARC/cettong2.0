import { getCurrentUser, jsonError } from "@/lib/auth";

export async function GET(request: Request) {
  try {
    const current = await getCurrentUser(request);
    return Response.json({ current, configuration: { oauthReady: false, paymentReady: false } }, {
      headers: { "cache-control": "private, no-store" },
    });
  } catch (error) {
    return jsonError(error);
  }
}
