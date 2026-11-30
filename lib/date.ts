export function chinaDateKey(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

export function addReviewDays(days: number) {
  return new Date(Date.now() + days * 86400000);
}
