import ProductPage from "../page";
import { publicPageMetadata } from "@/lib/site";

export const metadata = publicPageMetadata(
  "四六级备考指南",
  "查看英语四、六级笔试题型、分值比例和考试规则，按时间安排复习，并学习听力、阅读、写作、翻译和口语方法。",
  "/learn",
);

export default function ExamGuidePage() {
  return <ProductPage view="learn" />;
}
