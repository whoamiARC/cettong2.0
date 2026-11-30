export type AdSenseEnv = {
  ADSENSE_CLIENT_ID?: string;
  ADSENSE_ADS_ENABLED?: string;
};

export const ADSENSE_CLIENT_HEADER = "x-cettong-adsense-client";
export const ADSENSE_ENABLED_HEADER = "x-cettong-adsense-enabled";

export function adsenseClientId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const client = value.trim();
  return /^ca-pub-\d{16}$/.test(client) && client !== "ca-pub-0000000000000000" ? client : null;
}

export function adsensePublisherRecord(client: string): string {
  return `google.com, ${client.slice(3)}, DIRECT, f08c47fec0942fa0\n`;
}

// Only the Worker may supply these public settings to server-rendered pages.
// Strip incoming values so a visitor cannot choose a publisher or enable ads.
export function adsenseRequestHeaders(request: Request, env: AdSenseEnv): Headers {
  const headers = new Headers(request.headers);
  headers.delete(ADSENSE_CLIENT_HEADER);
  headers.delete(ADSENSE_ENABLED_HEADER);
  const url = new URL(request.url);
  const client = adsenseClientId(env.ADSENSE_CLIENT_ID);
  if (url.origin === "https://www.cettong.com" && client) {
    headers.set(ADSENSE_CLIENT_HEADER, client);
    if (env.ADSENSE_ADS_ENABLED === "true") headers.set(ADSENSE_ENABLED_HEADER, "true");
  }
  return headers;
}
