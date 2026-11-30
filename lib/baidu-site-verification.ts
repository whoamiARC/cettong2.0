// Public ownership proof supplied by the site owner, not an API credential.
export const BAIDU_VERIFICATION_PATH = "/baidu_verify_codeva-qbIgPFa2d9.html";
export const BAIDU_VERIFICATION_CONTENT = "bf80b841f4a56023e23a24fa3df6479a";

// Serve the exact .html URL before the app router; static-asset HTML
// normalization would otherwise redirect it to an extensionless path.
export function baiduSiteVerificationResponse(request: Request): Response | null {
  if (new URL(request.url).pathname !== BAIDU_VERIFICATION_PATH) return null;

  const headers = {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "public, max-age=300",
    "X-Content-Type-Options": "nosniff",
  };
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", {
      status: 405,
      headers: { ...headers, "Cache-Control": "no-store", Allow: "GET, HEAD" },
    });
  }
  return new Response(request.method === "HEAD" ? null : BAIDU_VERIFICATION_CONTENT, { headers });
}
