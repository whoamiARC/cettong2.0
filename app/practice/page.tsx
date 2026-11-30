import ProductPage from "../page";
import { publicPageMetadata } from "@/lib/site";

export const metadata = publicPageMetadata("每日刷题", "使用原创四六级题目进行听力、阅读、翻译和写作专项训练，题目不与历年真题资料混用。", "/practice");

export default function PracticePage() {
  return <ProductPage view="practice" />;
}
