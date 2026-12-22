import { describe, expect, it } from "vitest";
import {
  CACHE_TTL_MS,
  clearTranslationCache,
  createMemoryBackend,
  deleteBergamotPair,
  getBergamotPairFiles,
  getCachedTranslation,
  listInstalledBergamotPairs,
  putCachedTranslation,
  saveBergamotPairFiles,
} from "../../src/storage/idb";

describe("extension-owned IDB L2 cache and model store", () => {
  it("stores, retrieves, expires by TTL, and clears translations", async () => {
    const backend = createMemoryBackend();
    const now = 1_000_000;
    const key = {
      sourceLang: "ru" as const,
      targetLang: "en" as const,
      textNorm: "тест",
      contextCategory: "general",
      providerId: "bergamot-local",
    };

    await putCachedTranslation(key, "Test", { backend, now: () => now });
    expect(await getCachedTranslation(key, { backend, now: () => now + 1000 })).toBe("Test");

    // Expired after TTL
    expect(await getCachedTranslation(key, { backend, now: () => now + CACHE_TTL_MS + 1 })).toBeNull();

    // Clear cache removes everything
    await putCachedTranslation(key, "Test 2", { backend, now: () => now });
    await clearTranslationCache({ backend });
    expect(await getCachedTranslation(key, { backend, now: () => now })).toBeNull();
  });

  it("evicts least-recently-used entries when exceeding maxEntries", async () => {
    const backend = createMemoryBackend();
    let tick = 100;
    const mkKey = (n: number) => ({
      sourceLang: "ru" as const,
      targetLang: "en" as const,
      textNorm: `слово ${n}`,
      contextCategory: "general",
      providerId: "bergamot-local",
    });

    await putCachedTranslation(mkKey(1), "word 1", { backend, now: () => (tick += 10), maxEntries: 2 });
    await putCachedTranslation(mkKey(2), "word 2", { backend, now: () => (tick += 10), maxEntries: 2 });
    // Touch entry 1 so entry 2 becomes oldest
    await getCachedTranslation(mkKey(1), { backend, now: () => (tick += 10) });
    // Allow async LRU touch to flush
    await new Promise((r) => setTimeout(r, 0));
    await putCachedTranslation(mkKey(3), "word 3", { backend, now: () => (tick += 10), maxEntries: 2 });

    expect(await getCachedTranslation(mkKey(1), { backend, now: () => tick })).toBe("word 1");
    expect(await getCachedTranslation(mkKey(2), { backend, now: () => tick })).toBeNull();
    expect(await getCachedTranslation(mkKey(3), { backend, now: () => tick })).toBe("word 3");
  });

  it("saves, lists, and deletes Bergamot model pair records", async () => {
    const backend = createMemoryBackend();
    const record = {
      pair: "ru-en" as const,
      modelName: "model.ruen.intgemm.alphas.bin",
      architecture: "base-memory",
      model: new Uint8Array([1, 2, 3]).buffer,
      lex: new Uint8Array([4, 5]).buffer,
      vocab: new Uint8Array([6]).buffer,
      hashes: { model: "a", lex: "b", vocab: "c" },
      totalBytes: 6,
      installedAt: 12345,
    };

    await saveBergamotPairFiles(record, { backend });
    expect((await getBergamotPairFiles("ru-en", { backend }))?.totalBytes).toBe(6);
    expect(await listInstalledBergamotPairs({ backend })).toEqual([
      {
        pair: "ru-en",
        modelName: "model.ruen.intgemm.alphas.bin",
        architecture: "base-memory",
        totalBytes: 6,
        installedAt: 12345,
      },
    ]);

    await deleteBergamotPair("ru-en", { backend });
    expect(await getBergamotPairFiles("ru-en", { backend })).toBeNull();
    expect(await listInstalledBergamotPairs({ backend })).toEqual([]);
  });
});
