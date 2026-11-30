import { activateMembership, queryOrder, type AfdianOrder } from "@/lib/afdian";
import { requiredSecret } from "@/lib/runtime";
import { creditSpeakingOrder, speakingCheckoutId, speakingProduct } from "@/lib/speaking-credits";
import { recordAfdianOrder } from "@/lib/supporters";

const AFDIAN_DOCUMENTATION_TEST_ORDER = "202106232138371083454010626";

type AfdianWebhook = {
  data?: { type?: string; order?: AfdianOrder };
};

export async function POST(request: Request) {
  const raw = await request.text();
  try {
    const body = JSON.parse(raw) as AfdianWebhook;
    const order = body.data?.order;
    if (body.data?.type !== "order" || !order) return Response.json({ ec: 400, em: "invalid event" }, { status: 400 });
    if (order.out_trade_no === AFDIAN_DOCUMENTATION_TEST_ORDER) return Response.json({ ec: 200, em: "" });
    const speakingPlan = speakingProduct()?.plan;
    if (speakingCheckoutId(order) || (speakingPlan && order.plan_id === speakingPlan)) {
      const verified = await queryOrder(order.out_trade_no);
      if (!verified || !await creditSpeakingOrder(verified)) {
        return Response.json({ ec: 422, em: "speaking order verification failed" }, { status: 422 });
      }
      return Response.json({ ec: 200, em: "" });
    }
    if (order.plan_id !== requiredSecret("AFDIAN_PLAN_ID")) {
      // 普通打赏 / 商品订单：核实后记入致谢墙（待审核），失败不影响爱发电回调
      try {
        const verified = await queryOrder(order.out_trade_no);
        if (verified && verified.user_id === order.user_id) await recordAfdianOrder({ ...verified, remark: verified.remark ?? order.remark });
      } catch (error) {
        console.error("Supporter wall record failed", error);
      }
      return Response.json({ ec: 200, em: "" });
    }
    const verifiedOrder = await queryOrder(order.out_trade_no);
    if (!verifiedOrder) return Response.json({ ec: 404, em: "order not found" }, { status: 404 });
    if (
      verifiedOrder.user_id !== order.user_id ||
      verifiedOrder.plan_id !== order.plan_id ||
      verifiedOrder.total_amount !== order.total_amount ||
      verifiedOrder.status !== order.status
    ) return Response.json({ ec: 401, em: "order verification failed" }, { status: 401 });
    await recordAfdianOrder(verifiedOrder).catch((error) => console.error("Supporter wall record failed", error));
    await activateMembership(verifiedOrder, raw);
    return Response.json({ ec: 200, em: "" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "webhook failed";
    return Response.json({ ec: 500, em: message }, { status: 500 });
  }
}
