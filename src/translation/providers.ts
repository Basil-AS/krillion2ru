// Multi-provider translation adapters (Google, MyMemory, Yandex Cloud, DeepL, LibreTranslate)
// executed strictly in the extension background context with bounded timeouts, L2 IDB cache,
// numeric preservation guards, and automatic failover.

import { ONLINE_PROVIDERS, type OnlineProvider } from "../core/answer-workflow";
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

// Digits cause MT engines to treat a protected English letter sequence as a number.
// Use exclusively alphabetic placeholders; reject corrupt or missing markers instead.
function latinMarker(index: number): string {
  let suffix = "";
  for (let n = index; n >= 0; n = Math.floor(n / 26) - 1) {
    suffix = String.fromCharCode(65 + n % 26) + suffix;
  }
  return `[KRLATIN${suffix}]`;
}

export function protectLatinPatterns(source: string): { masked: string; tokens: string[] } {
  const tokens: string[] = [];
  const mask = (token: string): string => {
    const marker = latinMarker(tokens.length);
    tokens.push(token);
    return marker;
  };

  // Quoted Latin literals first, so a quoted suffix is not masked twice.
  let masked = source.replace(
    /["'«»`\u201c\u201d\u2018\u2019\u201e\u201f]([A-Za-z][A-Za-z-]{0,18}|-[A-Za-z]{1,12})["'«»`\u201c\u201d\u2018\u2019\u201e\u201f]/g,
    (_m, inner: string) => mask(inner),
  );

  // Bare hyphenated suffixes/prefixes like -ing, -ed, -tion, un-, re-
  masked = masked.replace(/(?<![A-Za-z0-9])(-[A-Za-z]{1,10}|[A-Za-z]{1,10}-)(?![A-Za-z0-9])/g, (m) => mask(m));

  // Strictly single Latin letters after explicit letter qualifiers.
  // Never mask prepositions or the lowercase indefinite article "a".
  masked = masked.replace(
    /\b((?:the\s+)?letter|starts?\s+with(?:\s+the\s+letter)?|starting\s+with(?:\s+the\s+letter)?|begins?\s+with(?:\s+the\s+letter)?|beginning\s+with(?:\s+the\s+letter)?|ends?\s+(?:with|in)(?:\s+the\s+letter)?|ending\s+(?:with|in)(?:\s+the\s+letter)?|contains?\s+the\s+letter|containing\s+the\s+letter|without\s+the\s+letter|with\s+double)\s+([A-Za-z])\b(?!['’])/gi,
    (full, prefix: string, letter: string) => {
      if (letter === "a" && !/\bletter$/iu.test(prefix)) return full;
      return `${prefix} ${mask(letter)}`;
    },
  );

  return { masked, tokens };
}

export function restoreLatinPatterns(translated: string, tokens: readonly string[]): string | null {
  if (tokens.length === 0) return translated;
  let out = translated;
  for (let i = 0; i < tokens.length; i += 1) {
    const marker = latinMarker(i);
    const token = tokens[i];
    if (token === undefined) return null;
    const pattern = new RegExp(`\\[${marker.slice(1, -1)}\\]`, "giu");
    const matches = [...out.matchAll(pattern)];
    const match = matches[0];
    if (matches.length !== 1 || !match || match.index === undefined) return null;
    // A numeric label immediately before a Latin literal changes the actual constraint.
    if (/(?:^|[^\p{L}])(?:цифр[а-яё]*|числ[а-яё]+)\s*["«“‘']?\s*$/iu.test(out.slice(0, match.index))) return null;
    out = out.replace(pattern, `«${token}»`);
  }
  return /\[KRLATIN[A-Z]+\]/iu.test(out) ? null : out;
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
  context?: string,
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
      ...(context ? { context } : {}),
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
  private readonly activeComparisons = new Set<string>();
  private readonly cooldownUntil = new Map<string, number>();

  constructor(
    private readonly getSettings: () => Promise<Settings>,
    private readonly fetchImpl: typeof fetch = globalThis.fetch,
    private readonly backend?: StorageBackend,
  ) {}

  async translate(raw: unknown, signal: AbortSignal, benchmark = false): Promise<OnlineTranslateResponse> {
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

    const requested = msg.compareProvider;
    const comparison = requested !== undefined;
    if (comparison && ((!benchmark && (sourceLang !== "ru" || targetLang !== "en")) ||
        !settings.autoTranslateOnline || settings.providerStrategy !== "compare" ||
        !ONLINE_PROVIDERS.includes(requested as OnlineProvider) ||
        !settings.compareProviders.includes(requested as OnlineProvider))) return { text: null, provider: "", cached: false };
    const providers = comparison ? [requested as OnlineProvider].filter((id) =>
      (id !== "deepl" || !!settings.deeplApiKey) &&
      (id !== "yandex" || !!settings.yandexApiKey) &&
      (id !== "libretranslate" || isAllowedLibreUrl(settings.libreUrl))) : resolveOnlineProviderOrder(settings);
    const questionContext = settings.shareQuestionContext && sourceLang === "ru" && targetLang === "en" &&
      typeof msg.questionContext === "string" ? msg.questionContext.trim().slice(0, 1024) : "";
    if (providers.length === 0) return { text: null, provider: "", cached: false };

    const cacheKeyBase = {
      sourceLang,
      targetLang,
      textNorm: sourceLang === "en" && targetLang === "ru" ? text : text.toLowerCase(),
      // Do not reuse question translations created with old numeric markers.
      contextCategory: sourceLang === "en" && targetLang === "ru" ? `${contextCategory}:latin-v2` : contextCategory,
    };

    // Do not persist or reuse translations made with explicit question context.
    for (const providerId of providers) {
      if (benchmark || (providerId === "deepl" && questionContext)) continue;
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
      if (!benchmark && blockedUntil > now) continue;

      if (comparison && this.activeComparisons.has(providerId)) continue;
      if (comparison) this.activeComparisons.add(providerId);
      const deadline = AbortSignal.any([signal, AbortSignal.timeout(comparison && !benchmark ? 800 : PROVIDER_TIMEOUT_MS)]);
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
            questionContext || undefined,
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
      } finally {
        if (comparison) this.activeComparisons.delete(providerId);
      }

      if (signal.aborted || deadline.aborted) {
        if (comparison || signal.aborted) return { text: null, provider: "", cached: false };
        continue;
      }

      const restored = candidate !== null ? restoreLatinPatterns(candidate, protectedInput.tokens) : null;
      const valid = sanitizeTranslationOutput(text, restored, sourceLang, targetLang);
      if (valid !== null) {
        if (!benchmark) this.cooldownUntil.delete(providerId);
        if (!benchmark && !(providerId === "deepl" && questionContext)) void putCachedTranslation(
          { ...cacheKeyBase, providerId },
          valid,
          { backend: this.backend },
        ).catch(() => {});
        return { text: valid, provider: providerId, cached: false };
      }

      // Brief 15-second cooldown on failed/rate-limited provider so failover stays snappy.
      if (!benchmark) this.cooldownUntil.set(providerId, Date.now() + 15_000);
    }

    return { text: null, provider: "", cached: false };
  }
}
