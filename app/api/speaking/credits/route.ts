import { getCurrentUser, jsonError, requireUser } from "@/lib/auth";
import { assertSameOrigin, enforceRateLimit } from "@/lib/request-security";
import { getSpeakingCredits, speakingCheckout, speakingProduct } from "@/lib/speaking-credits";

const headers = { "cache-control": "no-store" };

export async function GET(request: Request) {
  try {
    const current = await getCurrentUser(request);
    const balance = current ? await getSpeakingCredits(current.user.id) : null;
    return Response.json({
      available: Boolean(speakingProduct()),
      signedIn: Boolean(current),
      balance,
      remaining: balance ? balance.freeRemaining + balance.savedRemaining : null,
    }, { headers });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const current = await requireUser(request);
    const product = speakingProduct();
    if (!product) return Response.json({ error: "AI 批改包暂未开放购买。" }, { status: 503, headers });
    await enforceRateLimit(request, "speaking-checkout", { limit: 12, windowSeconds: 600 });
    const location = await speakingCheckout(current.user.id, product);
    return new Response(null, { status: 303, headers: { ...headers, location } });
  } catch (error) {
    return jsonError(error);
  }
}
