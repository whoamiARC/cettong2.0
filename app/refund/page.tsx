import LegalPage from "../legal-page";
import { CETTONG_PRODUCT, PLATFORM_ACCOUNT } from "@/lib/platform-account";
import { publicPageMetadata } from "@/lib/site";

export const metadata = publicPageMetadata("支持与说明", "了解CET通免费服务、学习社区和爱发电自愿支持说明。", "/refund");

export default function RefundPage() {
  return <LegalPage eyebrow="SUPPORT & COMMUNITY" title="支持与说明" summary="CET通的核心学习功能和资料免费开放。公众号用于免费账号验证；加入QQ群和爱发电支持仍由你自愿选择。">
    <section><h2>1. 免费学习</h2><p>历年真题、原卷、听力、解析、刷题、背词、错题和收藏等核心功能免费使用。下载完整资料和跨设备同步需要注册免费账号，注册本身不收费。</p></section>
    <section><h2>2. 微信公众号</h2><p>CET通 是「煜零科技」公众号下的产品服务。回复“{PLATFORM_ACCOUNT.loginCommand}”可创建或验证{PLATFORM_ACCOUNT.name}，回复“{PLATFORM_ACCOUNT.recoveryCommand}”可找回账号并重置密码，回复“{CETTONG_PRODUCT.resourceCommand}”可领取额外复习资料。公众号验证不收费，也不是会员购买。</p></section>
    <section><h2>3. QQ学习群</h2><p>官方学习交流群为730715477，可用于交流备考进度和反馈资料问题。请遵守群规，不发布广告、违法信息或侵犯他人权益的内容。</p></section>
    <section><h2>4. 爱发电自愿支持</h2><p>如果网站对你有帮助，可以前往爱发电自由选择金额支持维护。支持不是购买会员，不会解锁额外站内权限，也不会自动续费；未支持的用户仍可完整使用免费功能。</p></section>
    <section><h2>5. 支持款处理</h2><p>爱发电收款、支付和退款由其平台规则及原支付渠道处理。如发生误付或重复支付，请保留订单号并优先在爱发电提交处理；CET通不会要求你提供支付密码或短信验证码。</p></section>
  </LegalPage>;
}
