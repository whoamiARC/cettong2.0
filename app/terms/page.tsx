import LegalPage from "../legal-page";
import { PLATFORM_ACCOUNT } from "@/lib/platform-account";
import { publicPageMetadata } from "@/lib/site";

export const metadata = publicPageMetadata("用户协议", `${PLATFORM_ACCOUNT.name}与 CET通 免费学习服务、社区和内容使用规则。`, "/terms");

export default function TermsPage() {
  return <LegalPage eyebrow="TERMS OF SERVICE" title="CET通用户协议" summary="请在注册或使用学习服务前阅读。本协议用于说明你与CET通之间的基本权利和责任。">
    <section><h2>1. 服务范围</h2><p>CET通提供英语四、六级历年真题资料检索、AI原创练习、大纲词汇、学习记录、错题复习和数据总结等服务。CET通是独立学习工具，不代表全国大学英语四、六级考试的主办或官方机构。</p></section>
    <section><h2>2. 账号与安全</h2><p>CET通 使用{PLATFORM_ACCOUNT.name}。新账号需关注「煜零科技」微信公众号并获取一次性“{PLATFORM_ACCOUNT.loginCommand}”；验证成功后由用户自行设置用户名和密码。忘记用户名或密码时，可在公众号发送“{PLATFORM_ACCOUNT.recoveryCommand}”，通过一次性找回码验证身份并重置密码。一个账号仅供注册人本人使用，不得转售、出租、共享或批量提供给他人。</p></section>
    <section><h2>3. 免费功能与账号</h2><p>真题目录、原卷、听力、答案解析、每日刷题、背词、错题和收藏等核心学习功能免费开放。为保护资料库、防止批量滥用并保存学习记录，下载完整文件和跨设备同步需要通过公众号验证注册免费的{PLATFORM_ACCOUNT.name}；关注和注册均不收费。</p></section>
    <section><h2>4. 学习内容说明</h2><p>AI原创题目和分析仅用于学习辅助，可能存在表达或判断误差，不构成考试成绩保证。真题、音频、解析及其他资料的权利归各自权利人所有；平台仅提供合法取得或获授权范围内的内容。若你认为相关内容侵犯权利，请提供权利证明联系我们处理。</p></section>
    <section><h2>5. 禁止行为</h2><p>不得以自动化程序批量抓取、下载或复制平台内容，不得滥用账号、攻击服务、干扰其他用户，不得将题库和资料重新打包销售或用于侵犯他人权利的用途。</p></section>
    <section><h2>6. 服务调整</h2><p>为保障安全、修复故障或更新内容，我们可能进行必要维护。出现较大范围或较长时间的服务中断时，我们会尽力公告并采取合理补救。法律另有规定或我们另有更有利承诺的，从其规定或承诺。</p></section>
  </LegalPage>;
}
