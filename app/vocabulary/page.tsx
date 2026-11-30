import ProductPage from "../page";
import { publicPageMetadata } from "@/lib/site";

export const metadata = publicPageMetadata("四六级大纲词汇", "按每日计划学习英语四、六级大纲词汇，自动记录熟练度并安排错词复习。", "/vocabulary");

export default function VocabularyPage() {
  return <ProductPage view="vocabulary" />;
}
