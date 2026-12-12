import ProductPage from "../page";
import { publicPageMetadata } from "@/lib/site";

export const metadata = publicPageMetadata("每日刷题", "免费练习英语四、六级原创题，涵盖听力、选词填空、长篇匹配、仔细阅读、翻译和写作。提交后查看解析，复习错题。", "/practice");

export default function PracticePage() {
  return <ProductPage view="practice" />;
}
