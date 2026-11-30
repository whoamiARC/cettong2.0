import CommunityActions from "./community-actions";

type MyLearningProps = {
  ready: boolean;
  name?: string;
  onAccount: () => void;
  onCopyGroup: () => void;
};

export default function MyLearning({ ready, name, onAccount, onCopyGroup }: MyLearningProps) {
  return <section className="my-learning" aria-labelledby="my-learning-title">
    <header><p className="study-kicker">MY LEARNING</p><h1 id="my-learning-title">我的</h1><p>学习总结、每日记录和收藏，都在这里。</p></header>
    <div className="my-account-card">
      <span className="my-account-avatar" aria-hidden="true">{ready ? name?.slice(0, 1) || "我" : "…"}</span>
      <div><h2>{ready ? name || "欢迎来到 CET通" : "正在加载账号…"}</h2><p>{ready && name ? "管理账号、绑定公众号与密码。" : "登录账号，同步你的学习档案。"}</p></div>
      <button type="button" disabled={!ready} onClick={onAccount}>{ready && name ? "账号设置" : "登录 / 注册"}<span aria-hidden="true"> →</span></button>
    </div>
    <nav className="my-learning-links" aria-label="我的学习档案">
      <a href="/summary"><span className="my-learning-icon" aria-hidden="true">▥</span><div><h2>刷题总结</h2><p>查看正确率、题型分布与学习时长</p></div><span aria-hidden="true">→</span></a>
      <a href="/heatmap"><span className="my-learning-icon" aria-hidden="true">▦</span><div><h2>学习记录</h2><p>全年热力图，每天的刷题与背词明细</p></div><span aria-hidden="true">→</span></a>
      <a href="/favorites"><span className="my-learning-icon" aria-hidden="true">♡</span><div><h2>我的收藏</h2><p>收藏的题目、单词和复习资料</p></div><span aria-hidden="true">→</span></a>
    </nav>
    <CommunityActions onCopyGroup={onCopyGroup} />
  </section>;
}
