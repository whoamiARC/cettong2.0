import { publicPageMetadata } from "@/lib/site";
import { GuideShell } from "../guide-shell";
import { ListeningExample } from "../worked-examples";

export const metadata = publicPageMetadata("四六级听力：用转折与因果做笔记", "通过原创听力口播稿学习记录问题、变化和结果，分辨数字、转折和地点信息在答案中的作用。", "/learn/listening");

export default function ListeningGuidePage() {
  return <GuideShell eyebrow="LISTENING / NOTE-TAKING" title="听力：用转折和因果记笔记" summary="听力笔记不是逐字听写。先抓住谁遇到了什么问题、采取了什么措施、结果怎样，再补能区分选项的细节。">
    <ListeningExample />
  </GuideShell>;
}
