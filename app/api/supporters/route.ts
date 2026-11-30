import { jsonError } from "@/lib/auth";
import { listPublicSupporters } from "@/lib/supporters";

export async function GET() {
  try {
    const data = await listPublicSupporters();
    return Response.json(data, { headers: { "cache-control": "public, max-age=120, s-maxage=300" } });
  } catch (error) {
    return jsonError(error);
  }
}
