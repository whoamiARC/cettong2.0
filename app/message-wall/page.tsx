import ProductPage from "../page";
import { headers } from "next/headers";
import { publicPageMetadata, SITE_URL } from "@/lib/site";
import type { WallSnapshot } from "@/lib/message-wall-data";

export const dynamic = "force-dynamic";
export const metadata = publicPageMetadata("备考留言墙", "贴一张留言，记录四六级备考的小进步，给一起备考的同学打气。", "/message-wall");

export default async function MessageWallPage() {
  let initialWall: WallSnapshot | undefined;
  try {
    const [{ getSessionUser }, { readMessageWallPage }] = await Promise.all([
      import("@/lib/auth"),
      import("@/lib/message-wall-data"),
    ]);
    const cookie = (await headers()).get("cookie");
    const viewer = cookie ? await getSessionUser(new Request(SITE_URL, { headers: { cookie } })) : null;
    const data = await readMessageWallPage({ viewerId: viewer?.id });
    initialWall = { viewerId: viewer?.id ?? null, data };
  } catch {
    // A temporary database failure leaves the interactive retry flow available.
  }
  return <ProductPage view="message-wall" initialWall={initialWall} />;
}
