export const PRESENCE_COOKIE = "cettong_presence";
export const ACTIVE_WINDOW_MINUTES = 15;

export function isPresenceVisitorId(value: string | null): value is string {
  return value !== null && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value);
}
