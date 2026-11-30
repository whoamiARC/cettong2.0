import { privatePageMetadata } from "@/lib/site";
import MessagesAdmin from "./messages-admin";

export const metadata = privatePageMetadata("留言墙管理", "查看留言和处理举报。");

export default function MessagesAdminPage() {
  return <MessagesAdmin />;
}
