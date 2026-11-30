import ProductPage from "../page";
import { privatePageMetadata } from "@/lib/site";

export const metadata = privatePageMetadata("刷题总结", "查看你的四六级刷题、背词与题型分布总结。");

export default function SummaryPage() {
  return <ProductPage view="summary" />;
}
