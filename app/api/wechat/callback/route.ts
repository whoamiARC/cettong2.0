import { hashWechatOpenId, issueWechatCode, readWechatXmlField, setWechatFollower, verifyWechatSignature, wechatTextReply } from "@/lib/wechat-auth";
import { CETTONG_PRODUCT, classifyOfficialAccountIntent, PLATFORM_ACCOUNT } from "@/lib/platform-account";

export const dynamic = "force-dynamic";

function signatureIsValid(request: Request) {
  const url = new URL(request.url);
  return verifyWechatSignature(
    url.searchParams.get("signature") ?? "",
    url.searchParams.get("timestamp") ?? "",
    url.searchParams.get("nonce") ?? "",
  );
}

function xmlResponse(body: string, status = 200) {
  return new Response(body, { status, headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "no-store" } });
}

export async function GET(request: Request) {
  if (!signatureIsValid(request)) return new Response("invalid signature", { status: 403 });
  const echo = new URL(request.url).searchParams.get("echostr");
  return echo ? new Response(echo, { headers: { "content-type": "text/plain; charset=utf-8" } }) : new Response("missing echostr", { status: 400 });
}

export async function POST(request: Request) {
  if (!signatureIsValid(request)) return new Response("invalid signature", { status: 403 });
  const url = new URL(request.url);
  if (url.searchParams.get("encrypt_type") === "aes") {
    return new Response("Please use plaintext message mode", { status: 400 });
  }

  const xml = await request.text();
  if (xml.length > 64_000) return new Response("payload too large", { status: 413 });
  const openid = readWechatXmlField(xml, "FromUserName");
  const officialAccount = readWechatXmlField(xml, "ToUserName");
  if (!openid || !officialAccount) return new Response("success");
  const openidHash = hashWechatOpenId(openid);
  const messageType = readWechatXmlField(xml, "MsgType").toLowerCase();
  const event = readWechatXmlField(xml, "Event").toLowerCase();
  const eventKey = readWechatXmlField(xml, "EventKey").toUpperCase();
  const content = readWechatXmlField(xml, "Content").replace(/\s/g, "");

  if (messageType === "event" && event === "unsubscribe") {
    await setWechatFollower(openidHash, false);
    return new Response("success");
  }

  const intent = classifyOfficialAccountIntent({
    content,
    eventKey,
    isSubscribe: messageType === "event" && event === "subscribe",
  });

  if (intent === "recovery" || intent === "login") {
    const msgId = readWechatXmlField(xml, "MsgId");
    const created = readWechatXmlField(xml, "CreateTime");
    const messageKey = /^\d{1,24}$/.test(msgId)
      ? "message:" + msgId
      : messageType === "event" && /^\d{10}$/.test(created) ? "event:" + created + ":" + event + ":" + eventKey : undefined;
    const issueStarted = performance.now();
    let code: string | null;
    try {
      code = await issueWechatCode(openidHash, intent, messageKey);
    } catch {
      console.error("WeChat verification reply could not issue a code", { purpose: intent });
      const command = intent === "recovery" ? PLATFORM_ACCOUNT.recoveryCommand : PLATFORM_ACCOUNT.loginCommand;
      return xmlResponse(wechatTextReply(openid, officialAccount, `暂时无法生成验证码，请稍后重新发送“${command}”。`));
    }
    const processingMs = Math.round(performance.now() - issueStarted);
    console.info("WeChat verification callback", { purpose: intent, processingMs, replied: code !== null });
    if (!code) return new Response("success");
    const guidance = intent === "recovery"
      ? "回到 www.cettong.com，选择“公众号验证 / 找回 → 找回账号”，网站会显示你的登录账号，并让你设置新密码。"
      : "回到 www.cettong.com 输入验证码；首次使用验证成功后，由你自己设置用户名和密码。请勿把验证码发给其他人。";
    const label = intent === "recovery" ? "找回码" : "验证码";
    return xmlResponse(wechatTextReply(openid, officialAccount, `【${PLATFORM_ACCOUNT.name} · ${label}】${code}\n10分钟内有效且仅可使用一次，重新获取后旧码立即失效。${guidance}`));
  }

  if (intent === "products") {
    await setWechatFollower(openidHash, true);
    return xmlResponse(wechatTextReply(openid, officialAccount, `【煜零科技 · 产品中心】\n1. ${CETTONG_PRODUCT.name}｜英语四六级学习\n${CETTONG_PRODUCT.url}\n\n统一账号验证码：${PLATFORM_ACCOUNT.loginCommand}\n忘记账号或密码：${PLATFORM_ACCOUNT.recoveryCommand}\n更多产品上线后会继续在这里更新。`));
  }

  if (intent === "cettong-resources") {
    await setWechatFollower(openidHash, true);
    return xmlResponse(wechatTextReply(openid, officialAccount, `【煜零科技 · ${CETTONG_PRODUCT.resourceCommand}】\n四六级原创学习、听力、解析、刷题和背词已全部免费开放：\n${CETTONG_PRODUCT.url}\n\n学习交流群：730715477\n需要注册或登录请回复“${PLATFORM_ACCOUNT.loginCommand}”。`));
  }

  await setWechatFollower(openidHash, true);
  return xmlResponse(wechatTextReply(openid, officialAccount, `【${PLATFORM_ACCOUNT.name}】\n注册或验证码登录：${PLATFORM_ACCOUNT.loginCommand}\n忘记账号或密码：${PLATFORM_ACCOUNT.recoveryCommand}\n查看旗下产品：${PLATFORM_ACCOUNT.productsCommand}\n\n【${CETTONG_PRODUCT.name}】\n领取四六级复习资料：${CETTONG_PRODUCT.resourceCommand}\n开始学习：${CETTONG_PRODUCT.url}\nQQ群：730715477`));
}
