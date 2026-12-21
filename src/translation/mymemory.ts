// Documented, anonymous MyMemory GET API. Never contribute data with /set.
// This module has no browser privileges and can be tested without networking.
export const MYMEMORY_ID = "mymemory";
export const MYMEMORY_ORIGIN = "https://api.mymemory.translated.net/*";
export const MYMEMORY_PORT = "kr2-mymemory-v1";
const ENDPOINT = "https://api.mymemory.translated.net/get";
const MAX_BYTES = 500;
const MAX_RESPONSE = 128 * 1024;

export function myMemoryPermissions(gecko: boolean) {
  return {
    origins: [MYMEMORY_ORIGIN],
    ...(gecko ? { data_collection: ["websiteContent" as const] } : {}),
  };
}

export function validRemoteDraft(value: unknown): value is string {
  if (typeof value !== "string" || !value.trim() ||
      !/[\u0400-\u04ff]/u.test(value) || new TextEncoder().encode(value).length > MAX_BYTES) return false;
  for (const char of value) {
    const code = char.charCodeAt(0);
    if (code < 32 || code === 127) return false;
  }
  return true;
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function decodeEntities(value: string): string {
  // Plain text only; never feed provider output into innerHTML.
  const entities: Readonly<Record<string, string>> = {
    amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " ",
  };
  return value.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]+));/giu,
    (match, decimal: string | undefined, hex: string | undefined, named: string | undefined) => {
      if (named) return Object.hasOwn(entities, named) ? entities[named] ?? match : match;
      const code = decimal ? Number(decimal) : Number.parseInt(hex ?? "", 16);
      return Number.isInteger(code) && code >= 32 && code <= 0x10ffff &&
        !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : match;
    });
}

export function parseMyMemory(value: unknown): string | null {
  if (!record(value) || (value.responseStatus !== 200 && value.responseStatus !== "200") ||
      value.quotaFinished === true || (value.responseDetails != null && value.responseDetails !== "") ||
      !record(value.responseData) || typeof value.responseData.translatedText !== "string" ||
      value.responseData.translatedText.length > 1024) return null;
  const text = decodeEntities(value.responseData.translatedText).trim();
  if (!text || !/[A-Za-z]/u.test(text) || /[\u0400-\u04ff]/u.test(text) ||
      /MYMEMORY WARNING|QUERY LENGTH LIMIT|PLEASE SELECT TWO DISTINCT LANGUAGES/i.test(text)) return null;
  for (const char of text) {
    const code = char.charCodeAt(0);
    if (code < 32 || code === 127) return null;
  }
  return text;
}

async function boundedJSON(response: Response, signal: AbortSignal): Promise<unknown> {
  const size = Number(response.headers.get("content-length"));
  if (size > MAX_RESPONSE || !response.body) {
    try { await response.body?.cancel(); } catch { /* already closed */ }
    return null;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let json = "";
  try {
    while (!signal.aborted) {
      const part = await reader.read();
      if (part.done) return JSON.parse(json + decoder.decode()) as unknown;
      bytes += part.value.byteLength;
      if (bytes > MAX_RESPONSE) return null;
      json += decoder.decode(part.value, { stream: true });
    }
    return null;
  } finally {
    try { await reader.cancel(); } catch { /* already closed */ }
    reader.releaseLock();
  }
}

export async function fetchMyMemory(
  text: string,
  signal: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<string | null> {
  if (signal.aborted || !validRemoteDraft(text)) return null;
  const url = new URL(ENDPOINT);
  url.searchParams.set("q", text.trim());
  url.searchParams.set("langpair", "ru|en");
  url.searchParams.set("mt", "1");
  try {
    const response = await fetcher(url.href, {
      method: "GET", signal, credentials: "omit", redirect: "error",
      cache: "no-store", referrerPolicy: "no-referrer",
      headers: { Accept: "application/json" },
    });
    if (!response.ok || signal.aborted) return null;
    return parseMyMemory(await boundedJSON(response, signal));
  } catch {
    // No raw provider error, request URL or draft goes into logs.
    return null;
  }
}

// Conservative per-background-lifetime limiter. The upstream IP quota
// remains authoritative across restarts/devices; never rotate identities.
export class MyMemoryBudget {
  private day = "";
  private used = 0;
  private nextAt = 0;

  allow(text: string, now = Date.now()): boolean {
    if (!validRemoteDraft(text) || !Number.isFinite(now)) return false;
    const day = new Date(now).toISOString().slice(0, 10);
    if (this.day !== day) {
      this.day = day;
      this.used = 0;
    }
    const size = new TextEncoder().encode(text.trim()).length;
    if (now < this.nextAt || this.used + size > 5000) return false;
    this.used += size;
    this.nextAt = now + 500;
    return true;
  }
}
