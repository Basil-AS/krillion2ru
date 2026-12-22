// Content-script client for the background offline Bergamot broker (kr2-bergamot-v1).

import { browser } from "wxt/browser";
import type { BergamotPair } from "../storage/idb";
import { BERGAMOT_PORT } from "./bergamot-broker";

type CacheEntry = Readonly<{ text: string; expires: number }>;

function requestBergamot(
  pair: BergamotPair,
  text: string,
  contextCategory: string,
  signal: AbortSignal,
): Promise<string | null> {
  if (signal.aborted || !text.trim() || text.length > 2048) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const port = browser.runtime.connect({ name: BERGAMOT_PORT });
      let finished = false;
      const abort = () => finish(null);
      function finish(value: string | null): void {
        if (finished) return;
        finished = true;
        signal.removeEventListener("abort", abort);
        try { port.disconnect(); } catch { /* disconnected */ }
        resolve(value);
      }
      signal.addEventListener("abort", abort, { once: true });
      port.onDisconnect.addListener(() => finish(null));
      port.onMessage.addListener((message: unknown) => {
        if (
          signal.aborted ||
          typeof message !== "object" ||
          message === null ||
          !("text" in message) ||
          typeof message.text !== "string" ||
          message.text.length > 2048
        ) {
          finish(null);
          return;
        }
        finish(message.text);
      });
      if (signal.aborted) finish(null);
      else {
        try {
          port.postMessage({ pair, text, contextCategory });
        } catch {
          finish(null);
        }
      }
    } catch {
      resolve(null);
    }
  });
}

export class BergamotClient {
  private readonly cache = new Map<string, CacheEntry>();
  private generation = 0;

  cached(pair: BergamotPair, text: string, contextCategory = "general"): string | null {
    const key = JSON.stringify([pair, text.trim().toLowerCase(), contextCategory]);
    const entry = this.cache.get(key);
    if (!entry) return null;
    this.cache.delete(key);
    if (entry.expires <= Date.now()) return null;
    this.cache.set(key, entry);
    return entry.text;
  }

  async translate(
    pair: BergamotPair,
    text: string,
    contextCategory: string,
    signal: AbortSignal,
  ): Promise<string | null> {
    if (signal.aborted || !text.trim()) return null;
    const hit = this.cached(pair, text, contextCategory);
    if (hit !== null) return hit;
    const generation = this.generation;
    const result = await requestBergamot(pair, text, contextCategory, signal);
    if (result === null || signal.aborted || generation !== this.generation) return null;
    const key = JSON.stringify([pair, text.trim().toLowerCase(), contextCategory]);
    this.cache.delete(key);
    this.cache.set(key, { text: result, expires: Date.now() + 600_000 });
    while (this.cache.size > 64) {
      const oldest = this.cache.keys().next().value;
      if (oldest === undefined) break;
      this.cache.delete(oldest);
    }
    return result;
  }

  reset(): void {
    this.generation += 1;
    this.cache.clear();
  }
}
