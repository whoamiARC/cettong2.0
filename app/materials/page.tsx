import ProductPage from "../page";
import { publicPageMetadata } from "@/lib/site";

export const metadata = publicPageMetadata("四六级真题资料", "按考试年份、月份和套数查找英语四、六级真题原卷、听力和已收录的答案解析。", "/materials");

export default function MaterialsPage() {
  return <ProductPage view="materials" />;
}
