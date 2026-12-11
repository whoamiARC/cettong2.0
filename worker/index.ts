/** Cloudflare Worker entry point for the vinext-starter template. */
import { handleImageOptimization, DEFAULT_DEVICE_SIZES, DEFAULT_IMAGE_SIZES } from "vinext/server/image-optimization";
import handler from "vinext/server/app-router-entry";
import { adsenseClientId, adsensePublisherRecord, adsenseRequestHeaders, type AdSenseEnv } from "../lib/adsense";
import { retiredMaterialPaths } from "../lib/exam-material-policy.mjs";

const retiredMaterialAssets = new Set(retiredMaterialPaths);

interface Env extends AdSenseEnv {
  ASSETS: Fetcher;
  RELAY_SECRET?: string;
  DB: D1Database;
  FILES: R2Bucket;
  IMAGES: {
    input(stream: ReadableStream): {
      transform(options: Record<string, unknown>): {
        output(options: { format: string; quality: number }): Promise<{ response(): Response }>;
      };
    };
  };
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

// Image security config. SVG sources with .svg extension auto-skip the
// optimization endpoint on the client side (served directly, no proxy).
// To route SVGs through the optimizer (with security headers), set
// dangerouslyAllowSVG: true in next.config.js and uncomment below:
// const imageConfig: ImageConfig = { dangerouslyAllowSVG: true };

// 香港服务器（Caddy）直接把请求转发到 *.workers.dev，并带上暗号 X-Lumen-Relay-Key。
// 暗号正确时，把请求还原成访客看到的 https://www.cettong.com/...，并写回访客真实 IP。
// （以前经 cettong-relay Worker 用服务绑定转发，两个 Worker 的 CPU 时间叠加，
//   在免费套餐下页面渲染会触发 “Worker exceeded CPU time limit” → Error 1101。）
function relayedRequest(request: Request, env: Env): Request | null {
  const secret = env.RELAY_SECRET?.trim();
  if (!secret || request.headers.get("x-lumen-relay-key") !== secret) return null;
  const url = new URL(request.url);
  url.protocol = "https:";
  url.hostname = "www.cettong.com";
  url.port = "";
  const headers = new Headers(request.headers);
  headers.delete("x-lumen-relay-key");
  headers.delete("x-relay-host");
  const clientIp = (request.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim();
  if (clientIp) {
    headers.set("cf-connecting-ip", clientIp);
    headers.set("x-real-ip", clientIp);
    headers.set("x-forwarded-for", clientIp);
  }
  headers.set("x-forwarded-host", "www.cettong.com");
  const hasBody = !["GET", "HEAD"].includes(request.method);
  return new Request(url.toString(), { method: request.method, headers, body: hasBody ? request.body : undefined, redirect: "manual" });
}

const worker = {
  async fetch(incoming: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const request = relayedRequest(incoming, env) ?? incoming;
    const url = new URL(request.url);

    // Keep the public site on one secure origin. A host-only session cookie set
    // on `www` is not available on the apex domain, and embedded mobile
    // browsers are especially prone to switching between the four HTTP/HTTPS
    // + apex/www variants. Redirect before any application route is handled so
    // login, OAuth callbacks and study data always share the same cookie jar.
    if ((url.hostname === "cettong.com" || url.hostname === "www.cettong.com")
      && (url.protocol !== "https:" || url.hostname !== "www.cettong.com")) {
      url.protocol = "https:";
      url.hostname = "www.cettong.com";
      url.port = "";
      return Response.redirect(url.toString(), 308);
    }

    if (url.pathname === "/ads.txt") {
      const client = adsenseClientId(env.ADSENSE_CLIENT_ID);
      const publicSite = url.origin === "https://www.cettong.com";
      const available = publicSite && client;
      const headers = {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": available ? "public, max-age=300" : "no-store",
        "X-Content-Type-Options": "nosniff",
      };
      if (request.method !== "GET" && request.method !== "HEAD") {
        return new Response("Method not allowed", { status: 405, headers: { ...headers, Allow: "GET, HEAD" } });
      }
      return new Response(request.method === "HEAD" ? null : available ? adsensePublisherRecord(client) : "Not found\n", {
        status: available ? 200 : 404,
        headers,
      });
    }

    if (retiredMaterialAssets.has(url.pathname)) {
      return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
    }

    // Old practice tabs still use this URL. Stream the built asset for them too.
    if (url.pathname === "/api/practice/bank" && env.ASSETS && (request.method === "GET" || request.method === "HEAD")) {
      const file = url.searchParams.get("revision") === "1" ? "revision.json" : "bank.json";
      const asset = await env.ASSETS.fetch(new Request(new URL(`/practice-data/${file}`, incoming.url), { method: request.method }));
      if (asset.ok) return asset;
    }

    if (url.pathname === "/_vinext/image") {
      const allowedWidths = [...DEFAULT_DEVICE_SIZES, ...DEFAULT_IMAGE_SIZES];
      return handleImageOptimization(request, {
        fetchAsset: (path) => env.ASSETS.fetch(new Request(new URL(path, request.url))),
        transformImage: async (body, { width, format, quality }) => {
          const result = await env.IMAGES.input(body).transform(width > 0 ? { width } : {}).output({ format, quality });
          return result.response();
        },
      }, allowedWidths);
    }

    return handler.fetch(new Request(request, { headers: adsenseRequestHeaders(request, env) }), env, ctx);
  },
};

export default worker;
