const SMALL = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

function integerToEnglish(value: number): string {
  const number = Math.trunc(Math.abs(value));
  if (number < 20) return SMALL[number];
  if (number < 100) return `${TENS[Math.floor(number / 10)]}${number % 10 ? `-${SMALL[number % 10]}` : ""}`;
  if (number < 1_000) return `${SMALL[Math.floor(number / 100)]} hundred${number % 100 ? ` ${integerToEnglish(number % 100)}` : ""}`;
  if (number < 1_000_000) return `${integerToEnglish(Math.floor(number / 1_000))} thousand${number % 1_000 ? ` ${integerToEnglish(number % 1_000)}` : ""}`;
  if (number < 1_000_000_000) return `${integerToEnglish(Math.floor(number / 1_000_000))} million${number % 1_000_000 ? ` ${integerToEnglish(number % 1_000_000)}` : ""}`;
  return String(number).split("").map((digit) => SMALL[Number(digit)]).join(" ");
}

function numberToEnglish(value: string): string {
  const normalized = value.replaceAll(",", "");
  if (!normalized.includes(".")) return integerToEnglish(Number(normalized));
  const [whole, decimal] = normalized.split(".");
  return `${integerToEnglish(Number(whole))} point ${decimal.split("").map((digit) => SMALL[Number(digit)]).join(" ")}`;
}

function yearToEnglish(value: string): string {
  const year = Number(value);
  const century = Math.floor(year / 100);
  const rest = year % 100;
  if (rest === 0) return `${integerToEnglish(century)} hundred`;
  if (year >= 2000 && year <= 2009) return `two thousand${rest ? ` ${integerToEnglish(rest)}` : ""}`;
  if (rest < 10) return `${integerToEnglish(century)} oh ${integerToEnglish(rest)}`;
  return `${integerToEnglish(century)} ${integerToEnglish(rest)}`;
}

function ordinalToEnglish(value: string): string {
  const base = numberToEnglish(value);
  const endings: Record<string, string> = { one: "first", two: "second", three: "third", five: "fifth", eight: "eighth", nine: "ninth", twelve: "twelfth" };
  const parts = base.split(/([ -])/);
  const last = parts.at(-1) ?? base;
  parts[parts.length - 1] = endings[last] ?? (last.endsWith("y") ? `${last.slice(0, -1)}ieth` : `${last}th`);
  return parts.join("");
}

export function normalizeEnglishSpeechText(input: string): string {
  return input
    .replace(/\b(\d{1,2}):(\d{2})\s*(a\.m\.|p\.m\.)?/gi, (_, hour: string, minute: string, period?: string) => `${integerToEnglish(Number(hour))} ${minute === "00" ? "o'clock" : Number(minute) < 10 ? `oh ${integerToEnglish(Number(minute))}` : integerToEnglish(Number(minute))}${period ? ` ${period}` : ""}`)
    .replace(/([$£¥])\s*(\d[\d,]*(?:\.\d+)?)/g, (_, symbol: string, amount: string) => `${numberToEnglish(amount)} ${symbol === "$" ? "dollars" : symbol === "£" ? "pounds" : "yuan"}`)
    .replace(/(\d[\d,]*(?:\.\d+)?)\s*%/g, (_, value: string) => `${numberToEnglish(value)} percent`)
    .replace(/\b((?:19|20)\d{2})\b/g, (_, value: string) => yearToEnglish(value))
    .replace(/\b(\d+)(st|nd|rd|th)\b/gi, (_, value: string) => ordinalToEnglish(value))
    .replace(/\b\d[\d,]*(?:\.\d+)?\b/g, (value) => numberToEnglish(value))
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;!?])/g, "$1")
    .trim();
}

export function normalizeListeningTranscript(input: string): string {
  return normalizeEnglishSpeechText(input.replace(/^[\t ]*(?:W|M|Woman|Man):[\t ]*/gim, ""));
}
