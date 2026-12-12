// Browser-only fallback for study sessions with blocked or full local storage.
const temporary = new Map<string, string | null>();
let readBlocked = false;

export const studyStorage = {
  getItem(key: string) {
    if (temporary.has(key)) return temporary.get(key) ?? null;
    if (readBlocked) return null;
    try { return window.localStorage.getItem(key); }
    catch { readBlocked = true; return null; }
  },
  setItem(key: string, value: string) {
    if (!readBlocked) {
      try {
        if (window.localStorage.getItem(key) !== value) window.localStorage.setItem(key, value);
        temporary.delete(key);
        return;
      } catch { /* Keep the new value available in this tab. */ }
    }
    temporary.set(key, value);
  },
  removeItem(key: string) {
    if (!readBlocked) {
      try {
        window.localStorage.removeItem(key);
        temporary.delete(key);
        return;
      } catch { /* Shadow the inaccessible value in this tab. */ }
    }
    temporary.set(key, null);
  },
  keys() {
    let keys = new Set<string>();
    if (!readBlocked) {
      try { keys = new Set(Object.keys(window.localStorage)); }
      catch { readBlocked = true; }
    }
    for (const [key, value] of temporary) {
      if (value === null) keys.delete(key);
      else keys.add(key);
    }
    return keys;
  },
};
