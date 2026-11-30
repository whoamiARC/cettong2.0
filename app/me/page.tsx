import ProductPage from "../page";
import { privatePageMetadata } from "@/lib/site";

export const metadata = privatePageMetadata("我的", "查看刷题总结、学习记录、热力图与收藏，管理你的 CET通 账号。");

export default function MyPage() {
  return <ProductPage view="me" />;
}
