import type { Metadata } from "next";

export const SITE_URL = "https://www.cettong.com";
export const HOME_TITLE = "CET通｜免费四六级原创刷题背词网站，完全开源";
export const HOME_DESCRIPTION = "CET通是完全开源的英语四、六级备考网站。免费练习原创听力、阅读、翻译和写作题，提交后查看解析。按计划背大纲词汇，复习错题和生词，记录每天的学习进度。";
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
