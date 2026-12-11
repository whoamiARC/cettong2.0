import ProductPage from "../page";
import { publicPageMetadata } from "@/lib/site";

export const metadata = publicPageMetadata("备考留言墙", "贴一张留言，记录四六级备考的小进步，给一起备考的同学打气。", "/message-wall");

export default function MessageWallPage() {
  return <ProductPage view="message-wall" />;
}
