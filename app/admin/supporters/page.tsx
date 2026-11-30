import { privatePageMetadata } from "@/lib/site";
import SupportersAdmin from "./supporters-admin";

export const metadata = privatePageMetadata("致谢墙管理", "审核爱发电支持者在首页致谢墙的展示。");

export default function SupportersAdminPage() {
  return <SupportersAdmin />;
}
