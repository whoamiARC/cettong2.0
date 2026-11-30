export const PLATFORM_ACCOUNT = {
  name: "煜零科技统一账号",
  shortName: "煜零账号",
  loginCommand: "验证码",
  recoveryCommand: "找回密码",
  productsCommand: "煜零产品",
} as const;

export const CETTONG_PRODUCT = {
  id: "cettong",
  name: "CET通",
  url: "https://www.cettong.com/",
  resourceCommand: "CET通资料",
} as const;

export type OfficialAccountIntent = "login" | "recovery" | "products" | "cettong-resources" | null;

export function classifyOfficialAccountIntent(input: {
  content: string;
  eventKey: string;
  isSubscribe?: boolean;
}): OfficialAccountIntent {
  const content = input.content.replace(/\s/g, "");
  const eventKey = input.eventKey.toUpperCase();

  if (
    eventKey === "YUZERO_RECOVERY"
    || content === PLATFORM_ACCOUNT.recoveryCommand
  ) return "recovery";

  if (
    input.isSubscribe
    || eventKey === "YUZERO_LOGIN"
    || content === PLATFORM_ACCOUNT.loginCommand
  ) return "login";

  if (
    eventKey === "YUZERO_PRODUCTS"
    || content === PLATFORM_ACCOUNT.productsCommand
    || /^(产品|产品中心)$/.test(content)
  ) return "products";

  if (
    eventKey === "CETTONG_RESOURCES"
    || content === CETTONG_PRODUCT.resourceCommand
    || /^(资料|真题|四六级)$/.test(content)
  ) return "cettong-resources";

  return null;
}
