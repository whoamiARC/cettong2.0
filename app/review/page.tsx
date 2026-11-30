import ProductPage from "../page";
import { privatePageMetadata } from "@/lib/site";

export const metadata = privatePageMetadata("错题复习", "复习你的四六级错题与错词记录。");

export default function ReviewPage() {
  return <ProductPage view="review" />;
}
