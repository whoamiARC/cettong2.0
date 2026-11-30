import { publicPageMetadata } from "@/lib/site";
import { GuideShell } from "../guide-shell";

export const metadata = publicPageMetadata("四六级词汇：在语境中辨析 maintain、retain、sustain", "用原创例句区分三个常见动词，学习先回忆、再核对、间隔复习的背词流程。", "/learn/vocabulary");

export default function VocabularyGuidePage() {
  return <GuideShell eyebrow="VOCABULARY / CONTEXT" title="背词：把词义放回句子" summary="认识一个中文释义，不等于能在阅读或写作中用对词。试着先回忆，再比较它在句子里承担什么动作。">
    <section><h2>同样是“保持”，对象并不一样</h2><p>下面三句均为本站自编。先遮住右侧解释，只看英文句子，判断三个动词各自搭配的对象。</p><div className="learn-vocab-cards"><article><span>01 / maintain</span><p lang="en">The team maintains a record of every repair.</p><p>团队持续维护一份维修记录。<b>maintain</b> 强调让记录、设备或某种状态继续处于可用、良好的状态。</p></article><article><span>02 / retain</span><p lang="en">Students retain more information when they explain an idea in their own words.</p><p>学生用自己的话解释概念时，往往更能记住信息。<b>retain</b> 的重点是“保留住已有的信息或事物”。</p></article><article><span>03 / sustain</span><p lang="en">A short break can help sustain attention during a long study session.</p><p>短暂休息有助于在较长的学习时段维持注意力。<b>sustain</b> 强调给持续中的过程或能力提供支持。</p></article></div></section>
    <section><h2>一个小练习</h2><p>给句子填词：<i>It is difficult to ____ attention when the room is noisy.</i> 如果想表达在嘈杂环境中维持注意力，<b>sustain</b> 比 <b>retain</b> 更贴合“持续支撑注意力”这个语境。<b>maintain</b> 在某些语境中也可与 attention 搭配，因此这不是完全排他的语法选择；真正写作时还要结合句意和搭配习惯，而不是只背一个中文对译。</p><p>再试着写一句关于学习记录的句子。若你想说“持续维护记录”，<i>maintain a study record</i> 比“把信息留在记忆中”的 <i>retain information</i> 更贴近目标意思。一个词的好例句，应该让你看见它的主语、宾语和使用场景。</p></section>
    <section><h2>把复习做成可执行的动作</h2><ol><li><b>第一次：</b>先看英文词和例句，自己说出大意，再点开释义核对。即使猜错，也要指出是哪一部分上下文让你误判。</li><li><b>过一段时间：</b>不看上一轮答案，重新用这个词造一个短句；若卡住，就把它标记为“还不熟”。</li><li><b>下一次复习：</b>把易混词放在一起比较搭配，而不是反复扫一张中英对照表。能解释“为什么这个词更合适”才算真正掌握。</li></ol><p>本站背词页支持顺序或随机学习，并可把“还不熟”的词放进复习记录。记录自己的判断只是辅助，最终仍要通过阅读和写作检验能否理解并使用。</p><p><a className="learn-action" href="/vocabulary">打开免费词库 <span aria-hidden="true">→</span></a></p></section>
  </GuideShell>;
}
