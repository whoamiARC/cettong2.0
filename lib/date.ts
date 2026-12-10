export function chinaDateKey(date = new Date()) {
  // Use the same Beijing calendar day key in every browser locale.
  return new Date(date.getTime() + 8 * 3_600_000).toISOString().slice(0, 10);
}

export function addReviewDays(days: number) {
  return new Date(Date.now() + days * 86400000);
}
