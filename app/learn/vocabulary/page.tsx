import { publicPageMetadata } from "@/lib/site";
import { GuideShell } from "../guide-shell";
import { VocabularyExample } from "../worked-examples";

export const metadata = publicPageMetadata("四六级词汇：在语境中辨析 maintain、retain、sustain", "用原创例句区分三个常见动词，学习先回忆、再核对、间隔复习的背词流程。", "/learn/vocabulary");

export default function VocabularyGuidePage() {
  return <GuideShell eyebrow="VOCABULARY / CONTEXT" title="背词：把词义放回句子" summary="认识一个中文释义，不等于能在阅读或写作中用对词。试着先回忆，再比较它在句子里承担什么动作。">
    <VocabularyExample />
  </GuideShell>;
}
