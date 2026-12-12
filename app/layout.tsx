import type { Metadata, Viewport } from "next";
import { HOME_DESCRIPTION, HOME_TITLE, SITE_URL } from "@/lib/site";
import SupportPrompt from "./support-prompt";
import "./globals.css";
import "./premium.css";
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
  title: { default: HOME_TITLE, template: "%s｜CET通" },
  description: HOME_DESCRIPTION,
  keywords: ["英语四级", "英语六级", "CET-4", "CET-6", "四六级原创刷题", "四六级背词", "免费四六级练习", "开源学习网站"],
  alternates: { canonical: "/" },
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }, { url: "/favicon-32.png", sizes: "32x32", type: "image/png" }],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
  appleWebApp: { capable: true, title: "CET通", statusBarStyle: "default" },
  manifest: "/site.webmanifest",
  openGraph: {
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    url: "/",
    siteName: "CET通",
    type: "website",
    locale: "zh_CN",
    images: [{ url: "/og-v2.png", width: 1731, height: 909, alt: "CET通四六级备考平台" }],
  },
  twitter: {
    card: "summary_large_image",
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    images: ["/og-v2.png"],
  },
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="zh-CN">
    <body>{children}<SupportPrompt /></body>
  </html>;
}
