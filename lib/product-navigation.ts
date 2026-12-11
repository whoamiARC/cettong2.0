export const productRoutes = {
  home: { path: "/", title: "CET通｜历年真题与四六级备考｜完全免费" },
  practice: { path: "/practice", title: "每日刷题｜CET通" },
  vocabulary: { path: "/vocabulary", title: "四六级大纲词汇｜CET通" },
  materials: { path: "/materials", title: "四六级真题资料｜CET通" },
  review: { path: "/review", title: "错题复习｜CET通" },
  favorites: { path: "/favorites", title: "我的收藏｜CET通" },
  summary: { path: "/summary", title: "刷题总结｜CET通" },
  heatmap: { path: "/heatmap", title: "自律热力图｜CET通" },
  me: { path: "/me", title: "我的｜CET通" },
  "message-wall": { path: "/message-wall", title: "备考留言墙｜CET通" },
} as const;

export type ProductView = keyof typeof productRoutes;
const viewsByPath = new Map<string, ProductView>(
  (Object.keys(productRoutes) as ProductView[]).map((view) => [productRoutes[view].path, view]),
);

export function productViewForPath(path: string) {
  return viewsByPath.get(path.replace(/\/+$/, "") || "/");
}
