import { baiduSiteVerificationResponse } from "../lib/baidu-site-verification";

// This Worker owns only the exact verification-file route. The main site's
// deployed version, assets, bindings, and database are intentionally untouched.
export default {
  fetch(request: Request): Response {
    return baiduSiteVerificationResponse(request)
      ?? new Response("Not found", { status: 404 });
  },
};
