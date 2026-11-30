import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { ADSENSE_CLIENT_HEADER, ADSENSE_ENABLED_HEADER, adsenseClientId } from "@/lib/adsense";
import { SITE_URL } from "@/lib/site";
import SupportPrompt from "./support-prompt";
import "./globals.css";
import "./premium.css";
import "./material-audio.css";
import "./word-history.css";
import "./learn/learn.css";
import "./mobile-practice.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: "CET通",
  title: { default: "CET通｜历年真题与四六级备考｜完全免费", template: "%s｜CET通" },
  description: "CET通提供英语四、六级历年真题、原创每日练习、大纲词汇、错题复习与学习数据。",
  keywords: ["英语四级", "英语六级", "CET-4", "CET-6", "四六级真题", "四六级刷题", "四六级词汇"],
  alternates: { canonical: "/" },
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }, { url: "/favicon-32.png", sizes: "32x32", type: "image/png" }],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
  appleWebApp: { capable: true, title: "CET通", statusBarStyle: "default" },
  manifest: "/site.webmanifest",
  openGraph: {
    title: "CET通｜四六级历年真题与每日练习",
    description: "历年真题、原创练习、大纲词汇、错题复习和全年学习数据。",
    url: "/",
    siteName: "CET通",
    type: "website",
    locale: "zh_CN",
    images: [{ url: "/og-v2.png", width: 1731, height: 909, alt: "CET通四六级备考平台" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "CET通｜四六级历年真题与每日练习",
    description: "历年真题、原创练习、大纲词汇、错题复习和全年学习数据。",
    images: ["/og-v2.png"],
  },
  robots: { index: true, follow: true },
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const requestHeaders = await headers();
  const client = adsenseClientId(requestHeaders.get(ADSENSE_CLIENT_HEADER));
  const adsEnabled = client && requestHeaders.get(ADSENSE_ENABLED_HEADER) === "true";
  return <html lang="zh-CN">
    <head>
      {client && <meta name="google-adsense-account" content={client} />}
      {adsEnabled && <script async crossOrigin="anonymous" src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${client}`} />}
    </head>
    <body>{children}<SupportPrompt /></body>
  </html>;
}
