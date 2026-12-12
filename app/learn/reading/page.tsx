import { publicPageMetadata } from "@/lib/site";
import { GuideShell } from "../guide-shell";
import { ReadingExample } from "../worked-examples";

export const metadata = publicPageMetadata("四六级仔细阅读：从原文定位到排除选项", "阅读一篇原创短文和完整例题，练习用原文证据判断因果关系并排除常见干扰项。", "/learn/reading");

export default function ReadingGuidePage() {
  return <GuideShell eyebrow="READING / WORKED EXAMPLE" title="仔细阅读：从定位到排除" summary="遇到“原因是什么”一类问题，不要只找重复出现的名词，要找引起变化的动作和结果。">
    <ReadingExample />
  </GuideShell>;
}
