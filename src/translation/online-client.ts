// Content-script client for the multi-provider background translator (kr2-translate-v1).
// Supports both EN->RU (questions) and RU->EN (answers) with tab-local L1 LRU cache.

import type { OnlineProvider } from "../core/answer-workflow";
import type { MeasuredTranslation } from "./candidates";
import { browser } from "wxt/browser";
import { type LangCode, ONLINE_TRANSLATE_PORT, type OnlineTranslateResponse } from "./providers";

type CacheEntry = Readonly<{ text: string; provider: string; expires: number }>;

function callPort(
  sourceLang: LangCode,
  targetLang: LangCode,
  text: string,
  contextCategory: string,
  signal: AbortSignal,
  compareProvider?: OnlineProvider,
  questionContext?: string,
  budgetMs?: number,
): Promise<OnlineTranslateResponse> {
  if (signal.aborted || !text.trim() || text.length > 1024) {
    return Promise.resolve({ text: null, provider: "", cached: false });
  }
  return new Promise((resolve) => {
    try {
      const port = browser.runtime.connect({ name: ONLINE_TRANSLATE_PORT });
      let finished = false;
      const finish = (value: OnlineTranslateResponse) => {
        if (finished) return;
        finished = true;
        signal.removeEventListener("abort", onAbort);
        try { port.disconnect(); } catch { /* ignore */ }
        resolve(value);
      };
      const onAbort = () => finish({ text: null, provider: "", cached: false });
      signal.addEventListener("abort", onAbort, { once: true });
      port.onDisconnect.addListener(() => finish({ text: null, provider: "", cached: false }));
      port.onMessage.addListener((message: unknown) => {
        if (
          signal.aborted ||
          typeof message !== "object" ||
          message === null ||
          !("text" in message) ||
          typeof (message as { text: unknown }).text !== "string"
        ) {
          finish({ text: null, provider: "", cached: false });
          return;
        }
        const m = message as { text: string; provider?: unknown; cached?: unknown };
        finish({
          text: m.text,
          provider: typeof m.provider === "string" ? m.provider : "",
          cached: m.cached === true,
        });
      });
      if (signal.aborted) finish({ text: null, provider: "", cached: false });
      else {
        try {
          port.postMessage({ sourceLang, targetLang, text, contextCategory, compareProvider, questionContext, budgetMs });
        } catch {
          finish({ text: null, provider: "", cached: false });
        }
      }
    } catch {
      resolve({ text: null, provider: "", cached: false });
    }
  });
}

export class OnlineTranslationClient {
  private readonly cache = new Map<string, CacheEntry>();
  private generation = 0;

  cached(
    sourceLang: LangCode,
    targetLang: LangCode,
    text: string,
    contextCategory = "general",
  ): Readonly<{ text: string; provider: string }> | null {
    const key = JSON.stringify([sourceLang, targetLang, sourceLang === "en" && targetLang === "ru" ? text.trim() : text.trim().toLowerCase(), contextCategory]);
    const entry = this.cache.get(key);
    if (!entry) return null;
    this.cache.delete(key);
    if (entry.expires <= Date.now()) return null;
    this.cache.set(key, entry);
    return { text: entry.text, provider: entry.provider };
  }

  async translate(
    sourceLang: LangCode,
    targetLang: LangCode,
    text: string,
    contextCategory: string,
    signal: AbortSignal,
    questionContext?: string,
    budgetMs?: number,
  ): Promise<Readonly<{ text: string; provider: string }> | null> {
    if (signal.aborted || !text.trim()) return null;
    const hit = questionContext ? null : this.cached(sourceLang, targetLang, text, contextCategory);
    if (hit) return hit;
    const gen = this.generation;
    const res = await callPort(sourceLang, targetLang, text, contextCategory, signal, undefined, questionContext, budgetMs);
    if (res.text === null || signal.aborted || gen !== this.generation) return null;
    if (questionContext) return { text: res.text, provider: res.provider };
    const key = JSON.stringify([sourceLang, targetLang, sourceLang === "en" && targetLang === "ru" ? text.trim() : text.trim().toLowerCase(), contextCategory]);
    this.cache.delete(key);
    this.cache.set(key, { text: res.text, provider: res.provider, expires: Date.now() + 600_000 });
    while (this.cache.size > 128) {
      const oldest = this.cache.keys().next().value;
      if (oldest === undefined) break;
      this.cache.delete(oldest);
    }
    return { text: res.text, provider: res.provider };
  }

  async compare(text: string, category: string, providers: readonly OnlineProvider[], signal: AbortSignal, questionContext?: string, maxProviders = 2): Promise<MeasuredTranslation[]> {
    const gen = this.generation;
    const cap = Math.max(1, Math.min(5, maxProviders));
    const budget = cap > 2 ? 1100 : 700;
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(budget + 150)]);
    const results = await Promise.all([...new Set(providers)].slice(0, cap).map(async (provider): Promise<MeasuredTranslation | null> => {
      const start = performance.now();
      const result = await callPort("ru", "en", text, category, deadline, provider, questionContext, budget);
      return result.text && result.provider === provider
        ? { text: result.text, provider, elapsedMs: performance.now() - start } : null;
    }));
    return signal.aborted || gen !== this.generation ? [] : results.filter((result): result is MeasuredTranslation => result !== null);
  }

  reset(): void {
    this.generation += 1;
    this.cache.clear();
  }
}
