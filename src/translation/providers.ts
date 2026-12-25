// Multi-provider translation adapters (Google, MyMemory, Yandex Cloud, DeepL, LibreTranslate)
// executed strictly in the extension background context with bounded timeouts, L2 IDB cache,
// numeric preservation guards, and automatic failover.

import type { Settings, TranslationProviderId } from "../core/settings";
import { getCachedTranslation, putCachedTranslation, type StorageBackend } from "../storage/idb";

export const ONLINE_TRANSLATE_PORT = "kr2-translate-v1";

export type LangCode = "ru" | "en";

export type OnlineTranslateRequest = Readonly<{
  text: string;
  sourceLang: LangCode;
  targetLang: LangCode;
  contextCategory?: string;
}>;

export type OnlineTranslateResponse = Readonly<{
  text: string | null;
  provider: string;
  cached: boolean;
}>;

const MAX_TEXT_LENGTH = 1024;
const PROVIDER_TIMEOUT_MS = 2500;

const LATIN_PLACEHOLDER_BASE = 99000;
const SKIP_ARTICLES = new Set(["a", "an", "the", "in", "on", "of", "to", "or", "and"]);

export function protectLatinPatterns(source: string): { masked: string; tokens: string[] } {
  const tokens: string[] = [];
  const mask = (token: string): string => {
    const id = LATIN_PLACEHOLDER_BASE + tokens.length;
    tokens.push(token);
    return String(id);
  };

  // 1. Hyphenated suffixes/prefixes like -ing, -ed, -tion, un-, re-
  let masked = source.replace(/(?<![A-Za-z])(-[A-Za-z]{1,10}|[A-Za-z]{1,10}-)(?![A-Za-z])/g, (m) => mask(m));

  // 2. Quoted Latin letters/substrings like "Q", 'ing', "-ed"
  masked = masked.replace(/(["'«»`])([A-Za-z-]{1,10})\1/g, (_m, _q, inner: string) => mask(inner));

  // 3. Explicit letter/ending qualifiers: "starting with Q", "ending in ing", "letter Z", "without the letter E"
  masked = masked.replace(
    /\b((?:the\s+)?letters?|starts?\s+with(?:\s+the\s+letter)?|starting\s+with(?:\s+the\s+letter)?|begins?\s+with(?:\s+the\s+letter)?|beginning\s+with(?:\s+the\s+letter)?|ends?\s+(?:with|in)(?:\s+the\s+(?:letter|suffix))?|ending\s+(?:with|in)(?:\s+the\s+(?:letter|suffix))?|contains?(?:\s+the\s+letter)?|containing(?:\s+the\s+letter)?|without\s+the\s+letter|with\s+double)\s+([A-Za-z]{1,6})\b/gi,
    (full, prefix: string, target: string) => {
      if (SKIP_ARTICLES.has(target.toLowerCase()) && target !== target.toUpperCase()) return full;
      return `${prefix} ${mask(target)}`;
    },
  );

  return { masked, tokens };
}

export function restoreLatinPatterns(translated: string, tokens: readonly string[]): string {
  if (tokens.length === 0) return translated;
  let out = translated;
  for (let i = 0; i < tokens.length; i += 1) {
    const placeholder = String(LATIN_PLACEHOLDER_BASE + i);
    const token = tokens[i];
    if (token !== undefined) {
      out = out.replaceAll(placeholder, `«${token}»`);
    }
  }
  return out;
}

function numericTokens(text: string): string[] {
  return text.match(/\d+(?:[.,]\d+)*/gu) ?? [];
}

export function preservesNumericTokens(source: string, translated: string): boolean {
  const src = numericTokens(source);
  if (src.length === 0) return true;
  const out = numericTokens(translated);
  if (src.length !== out.length) return false;
  return src.every((token, i) => token === out[i]);
}

export function sanitizeTranslationOutput(
  source: string,
  raw: string | null,
  sourceLang: LangCode,
  targetLang: LangCode,
): string | null {
  if (!raw) return null;
  const clean = raw.replace(/\s+/gu, " ").trim();
  if (!clean || clean.length > MAX_TEXT_LENGTH) return null;
  if (sourceLang === "ru" && targetLang === "en") {
    if (/[\u0400-\u04ff]/u.test(clean) || !/[A-Za-z0-9]/u.test(clean)) return null;
    return clean;
  }
  if (sourceLang === "en" && targetLang === "ru") {
    if (!/[\u0400-\u04ff]/u.test(clean)) return null;
    if (!preservesNumericTokens(source, clean)) return null;
    return clean;
  }
  return clean;
}

export async function translateWithGoogle(
  text: string,
  sourceLang: LangCode,
  targetLang: LangCode,
  signal: AbortSignal,
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<string | null> {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sourceLang}&tl=${targetLang}&dt=t&q=${encodeURIComponent(text)}`;
  const response = await fetchImpl(url, { signal });
  if (!response.ok) return null;
  const data = (await response.json()) as unknown;
  if (!Array.isArray(data) || !Array.isArray(data[0])) return null;
  const parts: string[] = [];
  for (const segment of data[0]) {
    if (Array.isArray(segment) && typeof segment[0] === "string") {
      parts.push(segment[0]);
    }
  }
  return parts.join("").trim() || null;
}

export async function translateWithMyMemory(
  text: string,
  sourceLang: LangCode,
  targetLang: LangCode,
  signal: AbortSignal,
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<string | null> {
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${sourceLang}|${targetLang}`;
  const response = await fetchImpl(url, { signal });
  if (!response.ok) return null;
  const data = (await response.json()) as {
    responseStatus?: number;
    responseData?: { translatedText?: unknown };
  };
  if (data.responseStatus !== 200) return null;
  const translated = data.responseData?.translatedText;
  if (typeof translated !== "string") return null;
  if (/MYMEMORY WARNING/i.test(translated)) return null;
  return translated.trim() || null;
}

export async function translateWithYandex(
  text: string,
  sourceLang: LangCode,
  targetLang: LangCode,
  apiKey: string,
  folderId: string,
  signal: AbortSignal,
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<string | null> {
  if (!apiKey.trim()) return null;
  const body: Record<string, unknown> = {
    sourceLanguageCode: sourceLang,
    targetLanguageCode: targetLang,
    texts: [text],
  };
  if (folderId.trim()) body.folderId = folderId.trim();
  const response = await fetchImpl("https://translate.api.cloud.yandex.net/translate/v2/translate", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Api-Key ${apiKey.trim()}`,
    },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok) return null;
  const data = (await response.json()) as { translations?: Array<{ text?: unknown }> };
  const translated = data.translations?.[0]?.text;
  return typeof translated === "string" ? translated.trim() || null : null;
}

export async function translateWithDeepL(
  text: string,
  sourceLang: LangCode,
  targetLang: LangCode,
  apiKey: string,
  signal: AbortSignal,
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<string | null> {
  const key = apiKey.trim();
  if (!key) return null;
  const endpoint = key.endsWith(":fx")
    ? "https://api-free.deepl.com/v2/translate"
    : "https://api.deepl.com/v2/translate";
  const response = await fetchImpl(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `DeepL-Auth-Key ${key}`,
    },
    body: JSON.stringify({
      text: [text],
      source_lang: sourceLang.toUpperCase(),
      target_lang: targetLang.toUpperCase(),
    }),
    signal,
  });
  if (!response.ok) return null;
  const data = (await response.json()) as { translations?: Array<{ text?: unknown }> };
  const translated = data.translations?.[0]?.text;
  return typeof translated === "string" ? translated.trim() || null : null;
}

export function isAllowedLibreUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "https:") return true;
    return parsed.protocol === "http:" && (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");
  } catch {
    return false;
  }
}

export async function translateWithLibreTranslate(
  text: string,
  sourceLang: LangCode,
  targetLang: LangCode,
  url: string,
  apiKey: string,
  signal: AbortSignal,
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<string | null> {
  if (!isAllowedLibreUrl(url)) return null;
  const body: Record<string, unknown> = {
    q: text,
    source: sourceLang,
    target: targetLang,
    format: "text",
  };
  if (apiKey.trim()) body.api_key = apiKey.trim();
  const response = await fetchImpl(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok) return null;
  const data = (await response.json()) as { translatedText?: unknown };
  return typeof data.translatedText === "string" ? data.translatedText.trim() || null : null;
}

export function resolveOnlineProviderOrder(settings: Settings): readonly ("google" | "mymemory" | "yandex" | "deepl" | "libretranslate")[] {
  const pref: TranslationProviderId = settings.provider;
  if (pref === "bergamot" || pref === "native") return [];
  const list: Array<"google" | "mymemory" | "yandex" | "deepl" | "libretranslate"> = [];
  const push = (id: "google" | "mymemory" | "yandex" | "deepl" | "libretranslate") => {
    if (!list.includes(id)) list.push(id);
  };

  if (pref === "deepl" && settings.deeplApiKey) push("deepl");
  else if (pref === "yandex" && settings.yandexApiKey) push("yandex");
  else if (pref === "libretranslate" && isAllowedLibreUrl(settings.libreUrl)) push("libretranslate");
  else if (pref === "google") push("google");
  else if (pref === "mymemory") push("mymemory");

  if (pref === "auto") {
    if (settings.deeplApiKey) push("deepl");
    if (settings.yandexApiKey) push("yandex");
    push("google");
    push("mymemory");
  } else {
    // Graceful fallback if primary provider hits rate limit or temporary outage.
    push("google");
    push("mymemory");
  }
  return list;
}

export function providerDisplayName(id: string): string {
  switch (id) {
    case "google": return "Google";
    case "yandex": return "Yandex";
    case "deepl": return "DeepL";
    case "mymemory": return "MyMemory";
    case "libretranslate": return "LibreTranslate";
    case "bergamot-local": return "Bergamot";
    case "browser-native": return "Браузер";
    default: return "Перевод";
  }
}

export class OnlineTranslationBroker {
  private readonly cooldownUntil = new Map<string, number>();

  constructor(
    private readonly getSettings: () => Promise<Settings>,
    private readonly fetchImpl: typeof fetch = globalThis.fetch,
    private readonly backend?: StorageBackend,
  ) {}

  async translate(raw: unknown, signal: AbortSignal): Promise<OnlineTranslateResponse> {
    if (signal.aborted || typeof raw !== "object" || raw === null) {
      return { text: null, provider: "", cached: false };
    }
    const msg = raw as Record<string, unknown>;
    const text = typeof msg.text === "string" ? msg.text.trim() : "";
    const sourceLang: LangCode | null = msg.sourceLang === "ru" || msg.sourceLang === "en" ? msg.sourceLang : null;
    const targetLang: LangCode | null = msg.targetLang === "ru" || msg.targetLang === "en" ? msg.targetLang : null;
    const contextCategory = typeof msg.contextCategory === "string" ? msg.contextCategory.slice(0, 64) : "general";

    if (!text || text.length > MAX_TEXT_LENGTH || !sourceLang || !targetLang || sourceLang === targetLang) {
      return { text: null, provider: "", cached: false };
    }

    const settings = await this.getSettings();
    if (!settings.enabled || (!settings.autoTranslateOnline && !settings.remoteMyMemory) || signal.aborted) {
      return { text: null, provider: "", cached: false };
    }

    const providers = resolveOnlineProviderOrder(settings);
    if (providers.length === 0) return { text: null, provider: "", cached: false };

    const cacheKeyBase = {
      sourceLang,
      targetLang,
      textNorm: text.toLowerCase(),
      contextCategory,
    };

    // Check L2 cache for any eligible provider first
    for (const providerId of providers) {
      const hit = await getCachedTranslation(
        { ...cacheKeyBase, providerId },
        { backend: this.backend },
      ).catch(() => null);
      if (hit !== null && !signal.aborted) {
        return { text: hit, provider: providerId, cached: true };
      }
    }

    const protectedInput =
      sourceLang === "en" && targetLang === "ru"
        ? protectLatinPatterns(text)
        : { masked: text, tokens: [] as string[] };
    const queryText = protectedInput.masked;

    const now = Date.now();
    for (const providerId of providers) {
      if (signal.aborted) break;
      const blockedUntil = this.cooldownUntil.get(providerId) ?? 0;
      if (blockedUntil > now) continue;

      const deadline = AbortSignal.any([signal, AbortSignal.timeout(PROVIDER_TIMEOUT_MS)]);
      let candidate: string | null = null;
      try {
        if (providerId === "google") {
          candidate = await translateWithGoogle(queryText, sourceLang, targetLang, deadline, this.fetchImpl);
        } else if (providerId === "mymemory") {
          candidate = await translateWithMyMemory(queryText, sourceLang, targetLang, deadline, this.fetchImpl);
        } else if (providerId === "yandex") {
          candidate = await translateWithYandex(
            queryText,
            sourceLang,
            targetLang,
            settings.yandexApiKey,
            settings.yandexFolderId,
            deadline,
            this.fetchImpl,
          );
        } else if (providerId === "deepl") {
          candidate = await translateWithDeepL(
            queryText,
            sourceLang,
            targetLang,
            settings.deeplApiKey,
            deadline,
            this.fetchImpl,
          );
        } else if (providerId === "libretranslate") {
          candidate = await translateWithLibreTranslate(
            queryText,
            sourceLang,
            targetLang,
            settings.libreUrl,
            settings.libreApiKey,
            deadline,
            this.fetchImpl,
          );
        }
      } catch {
        candidate = null;
      }

      if (signal.aborted) return { text: null, provider: "", cached: false };

      const restored = candidate !== null ? restoreLatinPatterns(candidate, protectedInput.tokens) : null;
      const valid = sanitizeTranslationOutput(text, restored, sourceLang, targetLang);
      if (valid !== null) {
        this.cooldownUntil.delete(providerId);
        void putCachedTranslation(
          { ...cacheKeyBase, providerId },
          valid,
          { backend: this.backend },
        ).catch(() => {});
        return { text: valid, provider: providerId, cached: false };
      }

      // Brief 15-second cooldown on failed/rate-limited provider so failover stays snappy.
      this.cooldownUntil.set(providerId, Date.now() + 15_000);
    }

    return { text: null, provider: "", cached: false };
  }
}
