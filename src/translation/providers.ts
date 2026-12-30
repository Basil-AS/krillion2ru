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
const PROVIDER_TIMEOUT_MS = 2500; // Isolated benchmark only.
const RUNTIME_BUDGET_MS = 1800;
const RUNTIME_ATTEMPT_MS = 850;
type FailureReason = "timeout" | "network" | "rate-limit" | "credentials" | "quota" | "unavailable" | "invalid-response";
type ProviderHealth = Readonly<{ reason: FailureReason; until: number; failures: number }>;
type ProviderAttempt = Readonly<{ text: string | null; reason: FailureReason; retryAfterMs?: number }>;

function responseFailure(response: Response): Pick<ProviderAttempt, "reason" | "retryAfterMs"> {
  const status = response.status;
  const reason: FailureReason = status === 429 ? "rate-limit" :
    status === 401 || status === 403 ? "credentials" :
    status === 402 || status === 456 ? "quota" : "unavailable";
  const raw = response.headers.get("Retry-After");
  const seconds = raw !== null && /^\d+$/u.test(raw) ? Number(raw) * 1000 : NaN;
  const delay = Number.isFinite(seconds) ? seconds : raw ? Date.parse(raw) - Date.now() : NaN;
  return { reason, ...(Number.isFinite(delay) ? { retryAfterMs: Math.max(0, Math.min(300_000, delay)) } : {}) };
}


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
  // Normalize thousands separators (comma, space, NBSP, narrow NBSP) between digit groups:
  // e.g. "10,000+" (EN) and "10 000+" / "10\u00a0000+" / "10000+" (RU) all normalize to "10000".
  let normalized = text;
  let prev = "";
  while (normalized !== prev) {
    prev = normalized;
    normalized = normalized.replace(/(\d)[,\u00a0\u202f ](?=\d{3}(?!\d))/gu, "$1");
  }
  return (normalized.match(/\d+(?:[.,]\d+)*/gu) ?? []).map((token) => token.replace(",", "."));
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
  private readonly activeAttempts = new Map<OnlineProvider, number>();
  private readonly health = new Map<OnlineProvider, ProviderHealth>();
  private healthGeneration = 0;
  private readonly lastSuccess = new Map<string, OnlineProvider>();

  // Only runtime state: no text, credentials, URLs or provider response bodies.
  status(settings: Settings): Readonly<{ preferred: OnlineProvider | null; next: OnlineProvider | null; active: OnlineProvider | null; failures: readonly { provider: OnlineProvider; reason: FailureReason; retryInMs: number }[] }> {
    const order = resolveOnlineProviderOrder(settings);
    const now = Date.now();
    const available = (id: OnlineProvider) => (this.health.get(id)?.until ?? 0) <= now;
    const last = this.lastSuccess.get("ru-en") ?? this.lastSuccess.get("en-ru");
    return {
      preferred: order[0] ?? null,
      next: order.find(available) ?? null,
      active: last && order.includes(last) && available(last) ? last : null,
      failures: [...this.health].filter(([id, state]) => order.includes(id) && state.until > now)
        .map(([provider, state]) => ({ provider, reason: state.reason, retryInMs: state.until - now })),
    };
  }

  resetHealth(): void {
    this.healthGeneration += 1;
    this.health.clear();
    this.lastSuccess.clear();
  }

  private failed(id: OnlineProvider, result: ProviderAttempt, generation: number): void {
    if (generation !== this.healthGeneration) return;
    const failures = (this.health.get(id)?.failures ?? 0) + 1;
    const base = result.reason === "credentials" || result.reason === "quota" ? 300_000 :
      result.reason === "rate-limit" ? 60_000 : 15_000;
    const pause = Math.min(300_000, Math.max(base * 2 ** Math.min(failures - 1, 4), result.retryAfterMs ?? 0));
    this.health.set(id, { reason: result.reason, until: Date.now() + pause, failures });
  }

  private attempt(
    id: OnlineProvider,
    signal: AbortSignal,
    milliseconds: number,
    run: (signal: AbortSignal, fetcher: typeof fetch) => Promise<string | null>,
  ): Promise<ProviderAttempt> {
    if (signal.aborted) return Promise.resolve({ text: null, reason: "network" });
    this.activeAttempts.set(id, (this.activeAttempts.get(id) ?? 0) + 1);
    const controller = new AbortController();
    return new Promise((resolve) => {
      let finished = false;
      let failure: Pick<ProviderAttempt, "reason" | "retryAfterMs"> = { reason: "invalid-response" };
      const finish = (result: ProviderAttempt) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        signal.removeEventListener("abort", cancel);
        resolve(result);
      };
      const cancel = () => {
        finish({ text: null, reason: "network" });
        controller.abort();
      };
      const timer = setTimeout(() => {
        finish({ text: null, reason: "timeout" });
        controller.abort();
      }, milliseconds);
      signal.addEventListener("abort", cancel, { once: true });
      const fetcher: typeof fetch = async (input, init) => {
        const response = await this.fetchImpl(input, init);
        if (!response.ok) failure = responseFailure(response);
        return response;
      };
      // The slot stays busy until the actual asynchronous operation settles,
      // even if an adapter ignores abort. A late value cannot win the race.
      void Promise.resolve().then(() => controller.signal.aborted ? null : run(controller.signal, fetcher)).then(
        (text) => finish({ text, ...failure }),
        () => finish({ text: null, reason: "network" }),
      ).finally(() => {
        const count = (this.activeAttempts.get(id) ?? 1) - 1;
        if (count <= 0) this.activeAttempts.delete(id);
        else this.activeAttempts.set(id, count);
      });
      if (signal.aborted) cancel();
    });
  }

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

    const start = performance.now();
    const generation = this.healthGeneration;
    const settings = await this.getSettings();
    if (!settings.enabled || (!settings.autoTranslateOnline && !settings.remoteMyMemory) || signal.aborted) {
      return { text: null, provider: "", cached: false };
    }

    const requested = msg.compareProvider;
    const comparison = requested !== undefined;
    const autoMultiAllowed =
      settings.provider === "auto" &&
      settings.autoTranslateOnline &&
      sourceLang === "ru" &&
      targetLang === "en" &&
      resolveOnlineProviderOrder(settings).includes(requested as OnlineProvider);
    if (
      comparison &&
      !autoMultiAllowed &&
      ((!benchmark && (sourceLang !== "ru" || targetLang !== "en")) ||
        !settings.autoTranslateOnline ||
        settings.providerStrategy !== "compare" ||
        !ONLINE_PROVIDERS.includes(requested as OnlineProvider) ||
        !settings.compareProviders.includes(requested as OnlineProvider))
    ) {
      return { text: null, provider: "", cached: false };
    }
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
      if (hit !== null && !signal.aborted && generation === this.healthGeneration) {
        return { text: hit, provider: providerId, cached: true };
      }
    }

    const protectedInput =
      sourceLang === "en" && targetLang === "ru"
        ? protectLatinPatterns(text)
        : { masked: text, tokens: [] as string[] };
    const queryText = protectedInput.masked;

    const budget = benchmark ? PROVIDER_TIMEOUT_MS : Math.max(1, Math.min(
      comparison ? 700 : RUNTIME_BUDGET_MS,
      typeof msg.budgetMs === "number" && Number.isFinite(msg.budgetMs) ? Math.floor(msg.budgetMs) : RUNTIME_BUDGET_MS,
    ));
    const deadline = start + budget;
    const available = (id: OnlineProvider) =>
      (benchmark || (this.health.get(id)?.until ?? 0) <= Date.now()) &&
      (this.activeAttempts.get(id) ?? 0) < (comparison ? 1 : 2);
    const candidates = providers.filter(available);
    for (const [index, providerId] of candidates.entries()) {
      if (signal.aborted || generation !== this.healthGeneration) break;
      if (!available(providerId)) continue;
      const remaining = Math.floor(deadline - performance.now());
      if (remaining <= 0) break;
      const eligibleCount = candidates.slice(index).filter(available).length;
      const slice = Math.max(1, Math.min(benchmark ? PROVIDER_TIMEOUT_MS : RUNTIME_ATTEMPT_MS,
        Math.floor(remaining / Math.max(1, eligibleCount))));
      const result = await this.attempt(providerId, signal, slice, (attemptSignal, fetcher) => {
        switch (providerId) {
          case "google": return translateWithGoogle(queryText, sourceLang, targetLang, attemptSignal, fetcher);
          case "mymemory": return translateWithMyMemory(queryText, sourceLang, targetLang, attemptSignal, fetcher);
          case "yandex": return translateWithYandex(queryText, sourceLang, targetLang, settings.yandexApiKey, settings.yandexFolderId, attemptSignal, fetcher);
          case "deepl": return translateWithDeepL(queryText, sourceLang, targetLang, settings.deeplApiKey, attemptSignal, fetcher, questionContext || undefined);
          case "libretranslate": return translateWithLibreTranslate(queryText, sourceLang, targetLang, settings.libreUrl, settings.libreApiKey, attemptSignal, fetcher);
        }
      });
      if (signal.aborted || generation !== this.healthGeneration) break;
      const restored = result.text !== null ? restoreLatinPatterns(result.text, protectedInput.tokens) : null;
      const valid = sanitizeTranslationOutput(text, restored, sourceLang, targetLang);
      if (valid !== null) {
        if (!benchmark) {
          this.health.delete(providerId);
          this.lastSuccess.set(`${sourceLang}-${targetLang}`, providerId);
        }
        if (!benchmark && !(providerId === "deepl" && questionContext)) void putCachedTranslation(
          { ...cacheKeyBase, providerId }, valid, { backend: this.backend },
        ).catch(() => {});
        return { text: valid, provider: providerId, cached: false };
      }
      if (!benchmark) this.failed(providerId, result, generation);
    }

    return { text: null, provider: "", cached: false };
  }
}
