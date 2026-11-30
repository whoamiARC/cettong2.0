import { paymentConfiguration } from "@/lib/afdian";
import { getCurrentUser, jsonError } from "@/lib/auth";

export async function GET(request: Request) {
  try {
    const current = await getCurrentUser(request);
    return Response.json({ current, configuration: paymentConfiguration() });
  } catch (error) {
    return jsonError(error);
  }
}
