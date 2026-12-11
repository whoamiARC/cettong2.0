import type { Metadata } from "next";

export const SITE_URL = "https://www.cettong.com";
export const SUPPORT_EMAIL = "support@cettong.com";

export function publicPageMetadata(title: string, description: string, path: string): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { title: `${title}｜CET通`, description, url: path },
    twitter: { title: `${title}｜CET通`, description },
  };
}

export function privatePageMetadata(title: string, description: string): Metadata {
  return { title, description, robots: { index: false, follow: false } };
}
