// Optional browser-provided bidirectional translation. No network client,
// third-party provider, account, permission escalation or eager download.
export interface NativeInstance {
  translate(text: string, options: { signal: AbortSignal }): Promise<string>;
  destroy(): void;
}

export interface NativeFactory {
  create(options: {
    sourceLanguage: "ru" | "en";
    targetLanguage: "ru" | "en";
    signal: AbortSignal;
  }): Promise<NativeInstance>;
}

export type NativeStatus = "unsupported" | "idle" | "preparing" | "ready" | "failed";

export function detectNativeTranslator(scope: unknown): NativeFactory | undefined {
  if (!scope || (typeof scope !== "object" && typeof scope !== "function")) return undefined;
  try {
    const candidate = (scope as { Translator?: unknown }).Translator;
    if (!candidate || (typeof candidate !== "object" && typeof candidate !== "function")) return undefined;
    if (typeof (candidate as Partial<NativeFactory>).create !== "function") return undefined;
    return candidate as NativeFactory;
  } catch {
    return undefined;
  }
}

// Resolve on abort even if a provider does not honor its signal. Late
// results cannot update callers; a late-created instance is destroyed.
function within<T>(
  parent: AbortSignal,
  milliseconds: number,
  run: (signal: AbortSignal) => Promise<T>,
  late?: (value: T) => void,
): Promise<T | null> {
  const deadline = new AbortController();
  const signal = AbortSignal.any([parent, deadline.signal]);
  if (signal.aborted) return Promise.resolve(null);
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => deadline.abort(), milliseconds);
    const onAbort = () => finish(null);
    function finish(value: T | null): void {
      if (settled) {
        if (value !== null) late?.(value);
        return;
      }
      settled = true;
      clearTimeout(timer);
      signal.removeEventListener("abort", onAbort);
      resolve(value);
    }
    signal.addEventListener("abort", onAbort, { once: true });
    try {
      // Synchronous invocation preserves transient activation for create().
      void run(signal).then(finish, () => finish(null));
    } catch {
      finish(null);
    }
  });
}

function destroy(instance: NativeInstance): void {
  try {
    instance.destroy();
  } catch {
    // A browser may already have destroyed an aborted instance.
  }
}

type CacheEntry = Readonly<{ value: string; expires: number }>;
const MAX_CACHE = 64;
const TTL_MS = 10 * 60 * 1000;
const SETUP_TIMEOUT = 120_000;
const REQUEST_TIMEOUT = 800;

export type NativeDirection = "ru-en" | "en-ru";

function validInput(text: string, question: string, direction: NativeDirection): boolean {
  return typeof text === "string" && text.length <= (direction === "en-ru" ? 4096 : 1024) &&
    !!text.trim() && typeof question === "string" && question.length <= 4096;
}

function cleanResult(value: unknown, direction: NativeDirection, source: string): string | null {
  if (typeof value !== "string" || value.length > (direction === "en-ru" ? 4096 : 1024)) return null;
  const text = value.trim();
  if (!text) return null;
  if (direction === "ru-en") {
    if (!/[A-Za-z]/u.test(text) || /[\u0400-\u04ff]/u.test(text)) return null;
  } else {
    if (!/[а-яё]/iu.test(text)) return null;
    // Conservative numeric guard; formatting changes may be rejected.
    // The original question remains visible even if this check passes:
    // numbers alone cannot certify semantic constraints or negations.
    const numbers = (input: string) => input.match(/[0-9]+(?:[.,][0-9]+)*/gu) ?? [];
    if (JSON.stringify(numbers(text)) !== JSON.stringify(numbers(source))) return null;
  }
  for (const character of text) {
    const code = character.charCodeAt(0);
    if (code < 32 || code === 127) return null;
  }
  return text;
}

export class NativeTextTranslator {
  private instance?: NativeInstance;
  private lifetime?: AbortController;
  private setup?: Promise<boolean>;
  private inference?: symbol;
  private failed = false;
  private readonly cache = new Map<string, CacheEntry>();

  constructor(
    private readonly factory = detectNativeTranslator(globalThis),
    private readonly direction: NativeDirection = "ru-en",
  ) {}

  get status(): NativeStatus {
    if (!this.factory) return "unsupported";
    if (this.instance) return "ready";
    if (this.setup) return "preparing";
    return this.failed ? "failed" : "idle";
  }

  // Call ONLY directly from an explicit trusted user gesture. The browser
  // may need to download language packs; never invoke during passive mount.
  prepare(): Promise<boolean> {
    if (!this.factory) return Promise.resolve(false);
    if (this.instance) return Promise.resolve(true);
    if (this.setup) return this.setup;
    const factory = this.factory;
    const lifetime = new AbortController();
    this.lifetime = lifetime;
    this.failed = false;
    const task = within(lifetime.signal, SETUP_TIMEOUT, (signal) => factory.create({
      sourceLanguage: this.direction === "ru-en" ? "ru" : "en",
      targetLanguage: this.direction === "ru-en" ? "en" : "ru", signal,
    }), destroy).then((instance) => {
      if (this.lifetime !== lifetime || lifetime.signal.aborted) {
        if (instance) destroy(instance);
        return false;
      }
      if (!instance) {
        this.failed = true;
        this.lifetime = undefined;
        return false;
      }
      this.instance = instance;
      return true;
    }).finally(() => {
      if (this.setup === task) this.setup = undefined;
    });
    this.setup = task;
    return task;
  }

  cached(text: string, question: string): string | null {
    if (!this.instance || !validInput(text, question, this.direction)) return null;
    const key = JSON.stringify([text, question]);
    const entry = this.cache.get(key);
    if (!entry) return null;
    this.cache.delete(key);
    if (entry.expires <= Date.now()) return null;
    this.cache.set(key, entry);
    return entry.value;
  }

  async translate(text: string, question: string, signal: AbortSignal): Promise<string | null> {
    const instance = this.instance;
    const lifetime = this.lifetime;
    if (!instance || !lifetime || signal.aborted || !validInput(text, question, this.direction)) return null;
    const cached = this.cached(text, question);
    if (cached !== null) return cached;
    // The question is only a local cache discriminator, not sent to any
    // translator. This is general MT, not authoritative entity resolution.
    const combined = AbortSignal.any([signal, lifetime.signal]);
    if (combined.aborted || this.inference) return null;
    const token = Symbol("inference");
    this.inference = token;
    const release = () => { if (this.inference === token) this.inference = undefined; };
    const value = await within(combined, REQUEST_TIMEOUT, (requestSignal) => {
      // The outer deadline can finish before the real model call does.
      // Keep that model occupied until it settles; never accumulate work.
      try {
        return Promise.resolve(instance.translate(text, { signal: requestSignal })).finally(release);
      } catch {
        release();
        return Promise.resolve("");
      }
    });
    if (combined.aborted || this.instance !== instance) return null;
    const result = cleanResult(value, this.direction, text);
    if (result === null) return null;
    const key = JSON.stringify([text, question]);
    this.cache.delete(key);
    this.cache.set(key, { value: result, expires: Date.now() + TTL_MS });
    while (this.cache.size > MAX_CACHE) {
      const oldest = this.cache.keys().next().value;
      if (oldest === undefined) break;
      this.cache.delete(oldest);
    }
    return result;
  }

  reset(): void {
    const instance = this.instance;
    this.instance = undefined;
    this.setup = undefined;
    this.inference = undefined;
    this.cache.clear();
    this.failed = false;
    this.lifetime?.abort();
    this.lifetime = undefined;
    if (instance) destroy(instance);
  }
}

// Retain the existing answer-provider import while sharing lifecycle logic.
export { NativeTextTranslator as NativeAnswerTranslator };
