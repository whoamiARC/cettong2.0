import { jsonError } from "@/lib/auth";
import { PLATFORM_ACCOUNT } from "@/lib/platform-account";
import { assertSameOrigin } from "@/lib/request-security";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    return Response.json({ error: `新账号需要先关注“煜零科技”微信公众号，并获取“${PLATFORM_ACCOUNT.loginCommand}”完成注册` }, { status: 403 });
  } catch (error) {
    return jsonError(error);
  }
}
