import { useEffect, type RefObject } from "react";
import { studyStorage } from "@/lib/study-storage";

// Each collection has its own dependency boundary. Changing the question
// cursor must not serialize an entire year of history or every saved word.
export function useStudyValue(key: string, value: object | string, ready: boolean, syncing: RefObject<boolean>) {
  useEffect(() => {
    if (!ready || syncing.current) return;
    studyStorage.setItem(key, typeof value === "string" ? value : JSON.stringify(value));
  }, [key, value, ready, syncing]);
}
