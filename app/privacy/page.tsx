import LegalPage from "../legal-page";
import { PLATFORM_ACCOUNT } from "@/lib/platform-account";
import { publicPageMetadata } from "@/lib/site";

export const metadata = publicPageMetadata("隐私政策", "了解CET通如何收集、使用和保护账号与学习进度信息。", "/privacy");

export default function PrivacyPage() {
  return <LegalPage eyebrow="PRIVACY POLICY" title="CET通隐私政策" updatedAt="2026年12月11日" summary="本政策说明煜零科技运营的 CET通 如何处理账号、学习记录、口语练习、留言墙和广告相关信息。我们不出售用户个人信息。">
    <section><h2>1. 我们收集的信息</h2><p>注册{PLATFORM_ACCOUNT.name}时会处理微信平台提供的用户标识，但仅保存加密后不可逆的身份摘要、关注状态和短时一次性验证码，不保存原始 OpenID。用户名会用于登录和展示；密码仅以不可逆的加密摘要保存，不保存明文。使用 CET通 学习功能时会记录答题、背词、收藏、错题、学习计划和活跃日期。</p></section>
    <section><h2>2. 公众号验证与社区</h2><p>新账号需要通过「煜零科技」微信公众号验证关注状态，用于注册、登录、防止批量滥用和账号找回。取消关注后，尚未使用的验证码会失效；已保存的{PLATFORM_ACCOUNT.name}和 CET通 学习记录不会因此自动删除。加入QQ群和微信赞赏均为自愿，站内免费功能开放使用。</p></section>
    <section id="speaking"><h2>口语录音和 AI 批改</h2><p>录音、选择本地音频和回听在浏览器内完成。你点击「同意并提交 AI 批改」后，CET通 才会将本次录音发送给 DeepSeek 开放平台进行英语转写。六级陈述还会发送转写文本及对应练习题，生成改进建议。该接口只在处理请求和返回结果时使用录音与转写，CET通 不会把它们写入账号数据库。DeepSeek 对输入、输出及相关音频的处理与保存适用其 <a href="https://cdn.deepseek.com/policies/zh-CN/deepseek-open-platform-privacy-policy.html">开放平台隐私政策</a>。请勿在录音中包含个人敏感信息或他人资料。你可以只录音和回听，或停止后续提交。</p></section>
    <section id="message-wall"><h2>留言墙和公开范围</h2><p>发布时，访客可以看到留言正文、账号昵称、发布时间及点赞数。网站保存留言与关联的账号信息，并记录点赞和举报以展示热度、防止重复操作和处理举报。留言会持续展示至你删除或网站移除。你可在相应留言上选择「删除」，其他用户可使用举报功能。请勿发布本人或他人的联系方式等个人信息。</p></section>
    <section><h2>3. 使用目的</h2><p>这些信息用于登录、同步学习进度、生成个人学习总结、阻止恶意请求以及改善产品稳定性。未经单独同意，我们不会将学习数据用于与本服务无关的营销。</p></section>
    <section><h2>站内访问统计</h2><p>网站统计首页打赏卡的曝光、打赏按钮点击和 QQ 群号复制是否成功。统计使用已有的访客 Cookie 生成每天不同的摘要，用于同一浏览器当天去重。管理后台仅显示按天汇总的数量和比例。统计不读取剪贴板内容、QQ 账号或加群结果。</p></section>
    <section><h2>4. 存储与保护</h2><p>{PLATFORM_ACCOUNT.name}凭证和 CET通 学习记录保存在受访问控制的云端数据库，资料文件与账号数据分开管理。我们采取会话令牌、密码加密、访问控制和接口限流等措施，但任何互联网服务都无法承诺绝对安全。</p></section>
    <section><h2>5. 共享与第三方</h2><p>除完成网站托管、公众号消息接收、必要的服务支持、上述按你选择启用的 AI 批改以及下述广告服务外，我们不会向无关第三方提供个人信息。微信和 QQ 会依据各自规则处理你在对应平台上的账号信息，CET通不会向它们提供你的刷题、背词或学习记录。</p></section>
    <section><h2>6. 你的权利</h2><p>你可以在站内查看和管理学习记录，可以在「我的」中注销账号，也可以联系 <a href="mailto:support@cettong.com">support@cettong.com</a> 申请更正、删除或复制个人信息。为防止冒用，我们会通过当前密码或已绑定「煜零科技」公众号的一次性找回码核验身份；法律要求保留的交易和安全记录将在法定期限后删除或匿名化。</p></section>
    <section><h2>7. 未成年人</h2><p>未满18周岁的用户应在监护人指导下使用本服务。不满14周岁的用户应由监护人阅读本政策，并在监护人同意后使用涉及个人信息的功能。若监护人发现未成年人未经同意提供了个人信息，可联系我们处理。</p></section>
    <section><h2>8. 广告与 Cookie</h2><p>为支持免费学习服务，CET通已接入 Google AdSense。广告服务启用后，Google 及其广告合作伙伴可能使用 Cookie、网络信标、IP 地址、设备及浏览器信息和页面访问记录，用于展示、衡量广告和防止欺诈；也可能根据你此前访问本站或其他网站的记录展示个性化广告。网站可能在广告审核期间加载 AdSense 脚本；广告展示以 Google 审核结果和投放条件为准。</p><p>CET通不会主动将账号密码、公众号身份标识或具体学习记录发送给广告平台。你可以在 <a href="https://myadcenter.google.com/">Google 我的广告中心</a>管理个性化广告，或通过 <a href="https://optout.aboutads.info/">第三方广告退出工具</a>管理参与供应商的广告偏好；停用个性化广告不等于停止全部广告或必要的数据处理。在适用地区，你也可以通过网站显示的隐私选项管理或撤回广告同意。你仍可使用免费的学习功能。</p><p>第三方信息处理详情见 <a href="https://policies.google.com/technologies/partner-sites?hl=zh-CN">Google 如何使用合作伙伴网站的信息</a>和 <a href="https://policies.google.com/privacy?hl=zh-CN">Google 隐私政策</a>。</p></section>
  </LegalPage>;
}
