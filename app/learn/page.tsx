import { publicPageMetadata } from "@/lib/site";

export const metadata = publicPageMetadata("四六级学习指南", "通过原创例题学习四六级仔细阅读、听力笔记和词汇复习方法，先看完整讲解，再进入免费练习。", "/learn");

const guides = [
  { href: "/learn/reading", tag: "READING", title: "仔细阅读：先找证据，再看选项", description: "用一篇自编短文走完定位、因果判断和干扰项排除，理解为什么“看起来相关”不等于答案。", action: "读完整例题" },
  { href: "/learn/listening", tag: "LISTENING", title: "听力：别把每个词都记下来", description: "用一段自编口播稿练习记录问题、变化和结果，重点听懂转折、因果和数字分别承担什么作用。", action: "看笔记示范" },
  { href: "/learn/vocabulary", tag: "VOCABULARY", title: "背词：从认得走向会用", description: "以 maintain、retain、sustain 为例，学会先回忆、再看语境、最后隔一段时间重新检索。", action: "看词义辨析" },
];

export default function LearningGuidesPage() {
  return <div className="learn-page">
    <header className="learn-topbar"><a className="learn-brand" href="/">CET<span>通</span></a><nav aria-label="学习指南导航"><a href="/practice">原创刷题</a><a href="/vocabulary">背词</a><a href="/materials">真题资料</a></nav></header>
    <main className="learn-container">
      <div className="learn-breadcrumb"><a href="/">首页</a><span aria-hidden="true">/</span><span>学习指南</span></div>
      <section className="learn-index-head"><p>LEARN THE METHOD</p><h1>先理解方法，再开始练习。</h1><div>题库能告诉你答对了没有，讲解还应该告诉你：证据在哪里、错误选项错在何处，以及下一次怎样自己判断。下面三份指南都可以直接阅读，无需注册。</div></section>
      <section className="learn-index-grid" aria-label="学习指南列表">{guides.map((guide, index) => <a key={guide.href} href={guide.href}><small>0{index + 1} / {guide.tag}</small><h2>{guide.title}</h2><p>{guide.description}</p><strong>{guide.action} <span aria-hidden="true">→</span></strong></a>)}</section>
      <section className="learn-index-method"><h2>怎么把指南用到自己的练习中？</h2><ol><li><b>先做判断：</b>做题或背词时，先写下自己的答案及理由，不急着翻译全部原文。</li><li><b>再核对证据：</b>读解析时找出原文中能支持答案的词句，也解释清楚其他选项为何不成立。</li><li><b>最后做一次回忆：</b>离开页面后，用自己的话复述解题线索；第二天再做一组同类题，看看方法能否迁移。</li></ol><p>本站的练习题为原创训练材料，与<a href="/materials">历年真题资料</a>分开呈现。指南示例也不是官方真题，适合用来练方法，不适合替代完整的考试模拟。</p></section>
    </main>
    <footer className="learn-footer"><span>CET通 · 独立的四六级学习工具</span><nav aria-label="网站说明"><a href="/terms">用户协议</a><a href="/privacy">隐私政策</a><a href="/refund">支持与说明</a></nav></footer>
  </div>;
}
