// Background broker for local offline Bergamot RU<->EN inference + extension-owned L2 IndexedDB cache.
// Never sends user text over the network.

import {
  type BergamotPair,
  getCachedTranslation,
  listInstalledBergamotPairs,
  putCachedTranslation,
  type StorageBackend,
} from "../storage/idb";
import type { BergamotEngine } from "./bergamot-engine";

export const BERGAMOT_ID = "bergamot-local";
export const BERGAMOT_PORT = "kr2-bergamot-v1";

export type BergamotRequestMessage = Readonly<{
  pair: BergamotPair;
  text: string;
  contextCategory?: string;
}>;

function validBergamotText(pair: BergamotPair, text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  if (pair === "ru-en") return /[\u0400-\u04ff]/u.test(trimmed);
  return /[A-Za-z]/u.test(trimmed) && !/[\u0400-\u04ff]/u.test(trimmed);
}

function numericTokens(text: string): string[] {
  return text.match(/\d+(?:[.,]\d+)*/gu) ?? [];
}

function preservesNumbers(source: string, translated: string): boolean {
  const srcNums = numericTokens(source);
  if (srcNums.length === 0) return true;
  const outNums = numericTokens(translated);
  if (srcNums.length !== outNums.length) return false;
  return srcNums.every((token, index) => token === outNums[index]);
}

function validOutput(pair: BergamotPair, source: string, output: string | null): string | null {
  if (!output) return null;
  const clean = output.trim();
  if (!clean || clean.length > 2048) return null;
  if (pair === "ru-en") {
    if (/[\u0400-\u04ff]/u.test(clean) || !/[A-Za-z0-9]/u.test(clean)) return null;
    return clean;
  }
  if (!/[\u0400-\u04ff]/u.test(clean)) return null;
  if (!preservesNumbers(source, clean)) return null;
  return clean;
}

export class BergamotBroker {
  constructor(
    private readonly isAllowed: () => Promise<boolean>,
    private readonly engine: BergamotEngine,
    private readonly backend?: StorageBackend,
  ) {}

  async installedPairs(): Promise<BergamotPair[]> {
    const list = await listInstalledBergamotPairs({ backend: this.backend });
    return list.map((item) => item.pair);
  }

  async translate(
    raw: unknown,
    signal: AbortSignal,
  ): Promise<Readonly<{ text: string | null; cached: boolean }>> {
    if (signal.aborted || typeof raw !== "object" || raw === null) {
      return { text: null, cached: false };
    }
    const msg = raw as Record<string, unknown>;
    const pair = msg.pair === "ru-en" || msg.pair === "en-ru" ? msg.pair : null;
    const text = typeof msg.text === "string" ? msg.text.trim() : "";
    const contextCategory = typeof msg.contextCategory === "string"
      ? msg.contextCategory.slice(0, 64)
      : "general";
    if (!pair || !validBergamotText(pair, text)) {
      return { text: null, cached: false };
    }
    if (!(await this.isAllowed()) || signal.aborted) {
      return { text: null, cached: false };
    }

    const sourceLang = pair === "ru-en" ? "ru" : "en";
    const targetLang = pair === "ru-en" ? "en" : "ru";
    const cacheKey = {
      sourceLang: sourceLang as "ru" | "en",
      targetLang: targetLang as "ru" | "en",
      textNorm: text.toLowerCase(),
      contextCategory,
      providerId: BERGAMOT_ID,
    };

    const hit = await getCachedTranslation(cacheKey, { backend: this.backend }).catch(() => null);
    if (hit !== null && !signal.aborted) {
      return { text: hit, cached: true };
    }

    const rawOutput = await this.engine.translate(pair, text, signal);
    if (signal.aborted) return { text: null, cached: false };
    const validated = validOutput(pair, text, rawOutput);
    if (validated === null) return { text: null, cached: false };

    void putCachedTranslation(cacheKey, validated, { backend: this.backend }).catch(() => {});
    return { text: validated, cached: false };
  }
}
