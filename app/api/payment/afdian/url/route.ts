import { buildPaymentUrl } from "@/lib/afdian";
import { jsonError, requireUser } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/request-security";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const { user } = await requireUser(request);
    return Response.json({ url: buildPaymentUrl(user.id) });
  } catch (error) {
    return jsonError(error);
  }
}
