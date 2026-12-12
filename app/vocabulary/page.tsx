import ProductPage from "../page";
import { publicPageMetadata } from "@/lib/site";

export const metadata = publicPageMetadata("四六级大纲词汇", "在 CET通 免费背词，按每日计划学习英语四、六级大纲词汇，记录熟练度并复习生词。", "/vocabulary");

export default function VocabularyPage() {
  return <ProductPage view="vocabulary" />;
}
