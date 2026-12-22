// Extension-owned IndexedDB storage (krillion2ru-db v1):
// - `translations`: bounded L2 persistent translation cache (512 entries, 7-day TTL, LRU)
// - `bergamot_models`: SHA-256 verified decompressed Mozilla Bergamot RU<->EN model blobs

export const IDB_NAME = "krillion2ru-db";
export const IDB_VERSION = 1;
export const TRANSLATIONS_STORE = "translations";
export const BERGAMOT_MODELS_STORE = "bergamot_models";

export const CACHE_MAX_ENTRIES = 512;
export const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const CACHE_NORM_VERSION = 1;
export const CACHE_POLICY_VERSION = 1;

export type BergamotPair = "ru-en" | "en-ru";

export type TranslationCacheKey = Readonly<{
  sourceLang: "ru" | "en";
  targetLang: "ru" | "en";
  textNorm: string;
  contextCategory: string;
  providerId: string;
}>;

export type TranslationCacheEntry = Readonly<{
  key: string;
  sourceLang: "ru" | "en";
  targetLang: "ru" | "en";
  textNorm: string;
  contextCategory: string;
  providerId: string;
  translated: string;
  normVersion: number;
  policyVersion: number;
  createdAt: number;
  updatedAt: number;
}>;

export type BergamotModelRecord = Readonly<{
  pair: BergamotPair;
  modelName: string;
  architecture: string;
  model: ArrayBuffer;
  lex: ArrayBuffer;
  vocab: ArrayBuffer;
  hashes: Readonly<{
    model: string;
    lex: string;
    vocab: string;
  }>;
  totalBytes: number;
  installedAt: number;
}>;

export type BergamotPairSummary = Readonly<{
  pair: BergamotPair;
  modelName: string;
  architecture: string;
  totalBytes: number;
  installedAt: number;
}>;

export interface StorageBackend {
  getTranslation(key: string): Promise<TranslationCacheEntry | null>;
  putTranslation(entry: TranslationCacheEntry): Promise<void>;
  listTranslations(): Promise<TranslationCacheEntry[]>;
  deleteTranslation(key: string): Promise<void>;
  clearTranslations(): Promise<void>;
  getModel(pair: BergamotPair): Promise<BergamotModelRecord | null>;
  putModel(record: BergamotModelRecord): Promise<void>;
  deleteModel(pair: BergamotPair): Promise<void>;
  listModels(): Promise<BergamotModelRecord[]>;
}

export function buildTranslationCacheKey(parts: TranslationCacheKey): string {
  return JSON.stringify([
    CACHE_NORM_VERSION,
    CACHE_POLICY_VERSION,
    parts.sourceLang,
    parts.targetLang,
    parts.textNorm,
    parts.contextCategory,
    parts.providerId,
  ]);
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
  });
}

export function createMemoryBackend(): StorageBackend {
  const translations = new Map<string, TranslationCacheEntry>();
  const models = new Map<BergamotPair, BergamotModelRecord>();
  return {
    async getTranslation(key) {
      return translations.get(key) ?? null;
    },
    async putTranslation(entry) {
      translations.set(entry.key, entry);
    },
    async listTranslations() {
      return [...translations.values()];
    },
    async deleteTranslation(key) {
      translations.delete(key);
    },
    async clearTranslations() {
      translations.clear();
    },
    async getModel(pair) {
      return models.get(pair) ?? null;
    },
    async putModel(record) {
      models.set(record.pair, record);
    },
    async deleteModel(pair) {
      models.delete(pair);
    },
    async listModels() {
      return [...models.values()];
    },
  };
}

export function createIndexedDbBackend(factory: IDBFactory = globalThis.indexedDB): StorageBackend {
  let dbPromise: Promise<IDBDatabase> | null = null;

  const openDb = (): Promise<IDBDatabase> => {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = factory.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(TRANSLATIONS_STORE)) {
          const store = db.createObjectStore(TRANSLATIONS_STORE, { keyPath: "key" });
          store.createIndex("updatedAt", "updatedAt", { unique: false });
        }
        if (!db.objectStoreNames.contains(BERGAMOT_MODELS_STORE)) {
          db.createObjectStore(BERGAMOT_MODELS_STORE, { keyPath: "pair" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        dbPromise = null;
        reject(req.error ?? new Error("Failed to open IndexedDB"));
      };
    });
    return dbPromise;
  };

  return {
    async getTranslation(key) {
      const db = await openDb();
      const tx = db.transaction(TRANSLATIONS_STORE, "readonly");
      const result = await requestToPromise(tx.objectStore(TRANSLATIONS_STORE).get(key));
      return (result as TranslationCacheEntry | undefined) ?? null;
    },
    async putTranslation(entry) {
      const db = await openDb();
      const tx = db.transaction(TRANSLATIONS_STORE, "readwrite");
      tx.objectStore(TRANSLATIONS_STORE).put(entry);
      await transactionDone(tx);
    },
    async listTranslations() {
      const db = await openDb();
      const tx = db.transaction(TRANSLATIONS_STORE, "readonly");
      const result = await requestToPromise(tx.objectStore(TRANSLATIONS_STORE).getAll());
      return (result as TranslationCacheEntry[]) ?? [];
    },
    async deleteTranslation(key) {
      const db = await openDb();
      const tx = db.transaction(TRANSLATIONS_STORE, "readwrite");
      tx.objectStore(TRANSLATIONS_STORE).delete(key);
      await transactionDone(tx);
    },
    async clearTranslations() {
      const db = await openDb();
      const tx = db.transaction(TRANSLATIONS_STORE, "readwrite");
      tx.objectStore(TRANSLATIONS_STORE).clear();
      await transactionDone(tx);
    },
    async getModel(pair) {
      const db = await openDb();
      const tx = db.transaction(BERGAMOT_MODELS_STORE, "readonly");
      const result = await requestToPromise(tx.objectStore(BERGAMOT_MODELS_STORE).get(pair));
      return (result as BergamotModelRecord | undefined) ?? null;
    },
    async putModel(record) {
      const db = await openDb();
      const tx = db.transaction(BERGAMOT_MODELS_STORE, "readwrite");
      tx.objectStore(BERGAMOT_MODELS_STORE).put(record);
      await transactionDone(tx);
    },
    async deleteModel(pair) {
      const db = await openDb();
      const tx = db.transaction(BERGAMOT_MODELS_STORE, "readwrite");
      tx.objectStore(BERGAMOT_MODELS_STORE).delete(pair);
      await transactionDone(tx);
    },
    async listModels() {
      const db = await openDb();
      const tx = db.transaction(BERGAMOT_MODELS_STORE, "readonly");
      const result = await requestToPromise(tx.objectStore(BERGAMOT_MODELS_STORE).getAll());
      return (result as BergamotModelRecord[]) ?? [];
    },
  };
}

let defaultBackend: StorageBackend | null = null;

function getDefaultBackend(): StorageBackend {
  if (!defaultBackend) {
    defaultBackend = typeof globalThis.indexedDB !== "undefined"
      ? createIndexedDbBackend(globalThis.indexedDB)
      : createMemoryBackend();
  }
  return defaultBackend;
}

export async function getCachedTranslation(
  parts: TranslationCacheKey,
  options?: { backend?: StorageBackend; now?: () => number },
): Promise<string | null> {
  const backend = options?.backend ?? getDefaultBackend();
  const now = options?.now ?? Date.now;
  const key = buildTranslationCacheKey(parts);
  const entry = await backend.getTranslation(key);
  if (!entry) return null;
  const current = now();
  if (entry.normVersion !== CACHE_NORM_VERSION ||
      entry.policyVersion !== CACHE_POLICY_VERSION ||
      current - entry.createdAt > CACHE_TTL_MS) {
    await backend.deleteTranslation(key);
    return null;
  }
  // Touch LRU timestamp asynchronously without blocking hit return.
  void backend.putTranslation({ ...entry, updatedAt: current }).catch(() => {});
  return entry.translated;
}

export async function putCachedTranslation(
  parts: TranslationCacheKey,
  translated: string,
  options?: { backend?: StorageBackend; now?: () => number; maxEntries?: number },
): Promise<void> {
  const trimmed = translated.trim();
  if (!trimmed || trimmed.length > 2048 || !parts.textNorm.trim()) return;
  const backend = options?.backend ?? getDefaultBackend();
  const now = options?.now ?? Date.now;
  const maxEntries = options?.maxEntries ?? CACHE_MAX_ENTRIES;
  const current = now();
  const key = buildTranslationCacheKey(parts);
  await backend.putTranslation({
    key,
    sourceLang: parts.sourceLang,
    targetLang: parts.targetLang,
    textNorm: parts.textNorm,
    contextCategory: parts.contextCategory,
    providerId: parts.providerId,
    translated: trimmed,
    normVersion: CACHE_NORM_VERSION,
    policyVersion: CACHE_POLICY_VERSION,
    createdAt: current,
    updatedAt: current,
  });

  const all = await backend.listTranslations();
  const expired: string[] = [];
  const active: TranslationCacheEntry[] = [];
  for (const item of all) {
    if (current - item.createdAt > CACHE_TTL_MS) expired.push(item.key);
    else active.push(item);
  }
  for (const expiredKey of expired) {
    await backend.deleteTranslation(expiredKey);
  }
  if (active.length > maxEntries) {
    active.sort((a, b) => a.updatedAt - b.updatedAt);
    const excess = active.length - maxEntries;
    for (let i = 0; i < excess; i += 1) {
      const victim = active[i];
      if (victim) await backend.deleteTranslation(victim.key);
    }
  }
}

export async function clearTranslationCache(
  options?: { backend?: StorageBackend },
): Promise<void> {
  const backend = options?.backend ?? getDefaultBackend();
  await backend.clearTranslations();
}

export async function getBergamotPairFiles(
  pair: BergamotPair,
  options?: { backend?: StorageBackend },
): Promise<BergamotModelRecord | null> {
  const backend = options?.backend ?? getDefaultBackend();
  return backend.getModel(pair);
}

export async function saveBergamotPairFiles(
  record: BergamotModelRecord,
  options?: { backend?: StorageBackend },
): Promise<void> {
  const backend = options?.backend ?? getDefaultBackend();
  await backend.putModel(record);
}

export async function deleteBergamotPair(
  pair: BergamotPair,
  options?: { backend?: StorageBackend },
): Promise<void> {
  const backend = options?.backend ?? getDefaultBackend();
  await backend.deleteModel(pair);
}

export async function listInstalledBergamotPairs(
  options?: { backend?: StorageBackend },
): Promise<BergamotPairSummary[]> {
  const backend = options?.backend ?? getDefaultBackend();
  const records = await backend.listModels();
  return records.map((record) => ({
    pair: record.pair,
    modelName: record.modelName,
    architecture: record.architecture,
    totalBytes: record.totalBytes,
    installedAt: record.installedAt,
  }));
}
