import ProductPage from "../page";
import { privatePageMetadata } from "@/lib/site";

export const metadata = privatePageMetadata("我的收藏", "查看你收藏的四六级题目、单词与资料。");

export default function FavoritesPage() {
  return <ProductPage view="favorites" />;
}
