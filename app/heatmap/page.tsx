import ProductPage from "../page";
import { privatePageMetadata } from "@/lib/site";

export const metadata = privatePageMetadata("自律热力图", "查看你的全年四六级学习记录和连续学习天数。");

export default function HeatmapPage() {
  return <ProductPage view="heatmap" />;
}
