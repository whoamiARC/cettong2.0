import LegalPage from "../legal-page";
import { PLATFORM_ACCOUNT } from "@/lib/platform-account";
import { EXAM_RIGHTS, SUPPORT_EMAIL, publicPageMetadata } from "@/lib/site";

export const metadata = publicPageMetadata("用户协议", `${PLATFORM_ACCOUNT.name}与 CET通 免费学习服务、社区和内容使用规则。`, "/terms");

export default function TermsPage() {
  return <LegalPage eyebrow="TERMS OF SERVICE" title="CET通用户协议" summary="请在注册或使用学习服务前阅读。本协议用于说明你与CET通之间的基本权利和责任。">
    <section><h2>1. 服务范围</h2><p>CET通提供英语四、六级历年真题资料检索、AI原创练习、大纲词汇、学习记录、错题复习和数据总结等服务。CET通是独立学习工具，不代表全国大学英语四、六级考试的主办或官方机构。</p></section>
    <section><h2>2. 账号与安全</h2><p>CET通 使用{PLATFORM_ACCOUNT.name}。新账号需关注「煜零科技」微信公众号并获取一次性“{PLATFORM_ACCOUNT.loginCommand}”；验证成功后由用户自行设置用户名和密码。忘记用户名或密码时，可在公众号发送“{PLATFORM_ACCOUNT.recoveryCommand}”，通过一次性找回码验证身份并重置密码。一个账号仅供注册人本人使用，不得转售、出租、共享或批量提供给他人。</p></section>
    <section><h2>3. 免费功能与账号</h2><p>真题目录、原卷、现有配套听力、每日刷题、背词、错题和收藏等核心学习功能免费开放。下载完整文件和跨设备同步需要注册免费的{PLATFORM_ACCOUNT.name}。</p></section>
    <section id="copyright"><h2>4. 学习内容与版权联系</h2><p>AI原创题目和分析仅用于学习辅助，可能存在表达或判断误差，不构成考试成绩保证。{EXAM_RIGHTS}</p><p>如需反馈版权问题，请将涉及的页面或文件链接、权利证明及联系方式发至 <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>。我们会核查并处理。</p></section>
    <section><h2>5. 禁止行为</h2><p>不得以自动化程序批量抓取、下载或复制平台内容，不得滥用账号、攻击服务、干扰其他用户，不得将题库和资料重新打包销售或用于侵犯他人权利的用途。</p></section>
    <section><h2>6. 服务调整</h2><p>为保障安全、修复故障或更新内容，我们可能进行必要维护。出现较大范围或较长时间的服务中断时，我们会尽力公告并采取合理补救。法律另有规定或我们另有更有利承诺的，从其规定或承诺。</p></section>
  </LegalPage>;
}
