import { activateMembership, queryOrder } from "@/lib/afdian";
import { jsonError, requireUser } from "@/lib/auth";
import { assertSameOrigin, enforceRateLimit } from "@/lib/request-security";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await enforceRateLimit(request, "payment-sync", { limit: 6, windowSeconds: 600 });
    const { user } = await requireUser(request);
    const payload = await request.json() as { orderNo?: string };
    const orderNo = payload.orderNo?.trim() ?? "";
    if (!/^\d{12,40}$/.test(orderNo)) return Response.json({ error: "请输入正确的爱发电订单号" }, { status: 400 });
    const order = await queryOrder(orderNo);
    if (!order) return Response.json({ error: "没有查询到该订单" }, { status: 404 });
    if (order.custom_order_id && order.custom_order_id !== user.id && order.user_id !== user.afdianUserId) {
      return Response.json({ error: "该订单不属于当前登录账号" }, { status: 403 });
    }
    const result = await activateMembership(order, JSON.stringify(order), "afdian.order.sync");
    return Response.json({ ok: true, ...result });
  } catch (error) {
    return jsonError(error);
  }
}
