const retiredPaths = [
  "/materials",
  "/api/materials",
  "/library",
  "/exam-paper-bundles",
  "/exam-explanations",
  "/practice-source-catalog",
  "/practice-source-catalog.json",
  "/practice-sources",
  "/__practice-source",
  "/previews",
  "/audio",
  "/data"
];

export function isRetiredArchivePath(pathname) {
  return retiredPaths.some((path) => pathname === path || pathname.startsWith(path + "/"));
}
