// Cross-browser Mozilla Bergamot v0.6.0 inference engine host.
// Uses a dedicated Web Worker on Gecko/Firefox and lazy ESM loading in Chrome MV3 ServiceWorker.

import { browser } from "wxt/browser";
import {
  type BergamotModelRecord,
  type BergamotPair,
  getBergamotPairFiles,
  type StorageBackend,
} from "../storage/idb";

export interface BergamotEngine {
  translate(pair: BergamotPair, text: string, signal?: AbortSignal): Promise<string | null>;
  unload(pair?: BergamotPair): Promise<void>;
}

interface BergamotAlignedMemory {
  getByteArrayView(): Uint8Array;
  delete(): void;
}
interface BergamotAlignedMemoryList {
  push_back(mem: BergamotAlignedMemory): void;
  delete(): void;
}
interface BergamotTranslationModel {
  delete(): void;
}
interface BergamotVectorString {
  push_back(val: string): void;
  delete(): void;
}
interface BergamotVectorResponseOptions {
  push_back(opt: { qualityScores: boolean; alignment: boolean; html: boolean }): void;
  delete(): void;
}
interface BergamotVectorResponse {
  size(): number;
  get(index: number): { getTranslatedText(): string };
  delete(): void;
}
interface BergamotBlockingService {
  translate(
    model: BergamotTranslationModel,
    input: BergamotVectorString,
    options: BergamotVectorResponseOptions,
  ): BergamotVectorResponse;
  delete(): void;
}
interface BergamotModule {
  AlignedMemory: new (size: number, alignment: number) => BergamotAlignedMemory;
  AlignedMemoryList: new () => BergamotAlignedMemoryList;
  TranslationModel: new (
    src: string,
    trg: string,
    cfg: string,
    model: BergamotAlignedMemory,
    lex: BergamotAlignedMemory | null,
    vocabs: BergamotAlignedMemoryList,
    quality: BergamotAlignedMemory | null,
  ) => BergamotTranslationModel;
  BlockingService: new (opts: { cacheSize: number }) => BergamotBlockingService;
  VectorString: new () => BergamotVectorString;
  VectorResponseOptions: new () => BergamotVectorResponseOptions;
}

type WorkerPending = {
  resolve: (value: unknown) => void;
  reject: (reason: unknown) => void;
};

function marianConfig(modelName: string): string {
  const precision = modelName.endsWith("intgemm8.bin") ? "int8shiftAll" : "int8shiftAlphaAll";
  return [
    "beam-size: 1",
    "normalize: 1.0",
    "word-penalty: 0",
    "max-length-break: 128",
    "mini-batch-words: 1024",
    "workspace: 128",
    "max-length-factor: 2.0",
    "skip-cost: true",
    "cpu-threads: 0",
    "quiet: true",
    "quiet-translation: true",
    `gemm-precision: ${precision}`,
    "alignment: soft",
  ].join("\n");
}

function pairLanguages(pair: BergamotPair): Readonly<{ source: "ru" | "en"; target: "ru" | "en" }> {
  return pair === "ru-en" ? { source: "ru", target: "en" } : { source: "en", target: "ru" };
}

class WorkerBergamotHost {
  private worker: Worker | null = null;
  private nextId = 1;
  private readonly pending = new Map<number, WorkerPending>();
  private initialized = false;
  private readonly loadedPairs = new Set<BergamotPair>();

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    const workerUrl = browser.runtime.getURL("/bergamot/worker.js" as never);
    const worker = new Worker(workerUrl);
    worker.onmessage = (event: MessageEvent<{ id: number; ok: boolean; result?: unknown; error?: string }>) => {
      const msg = event.data;
      const waiter = this.pending.get(msg.id);
      if (!waiter) return;
      this.pending.delete(msg.id);
      if (msg.ok) waiter.resolve(msg.result);
      else waiter.reject(new Error(msg.error ?? "Bergamot worker error"));
    };
    worker.onerror = () => {
      for (const [, waiter] of this.pending) waiter.reject(new Error("Bergamot worker crashed"));
      this.pending.clear();
      this.worker = null;
      this.initialized = false;
      this.loadedPairs.clear();
    };
    this.worker = worker;
    return worker;
  }

  private call(payload: Record<string, unknown>, transfer: Transferable[] = []): Promise<unknown> {
    const worker = this.ensureWorker();
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      worker.postMessage({ ...payload, id }, transfer);
    });
  }

  async ensureLoaded(record: BergamotModelRecord): Promise<void> {
    if (!this.initialized) {
      const wasmUrl = browser.runtime.getURL("/bergamot/bergamot-translator.wasm" as never);
      const wasm = await fetch(wasmUrl).then((res) => {
        if (!res.ok) throw new Error(`Failed to load bergamot WASM (${res.status})`);
        return res.arrayBuffer();
      });
      await this.call({ type: "init", wasm }, [wasm]);
      this.initialized = true;
    }
    if (this.loadedPairs.has(record.pair)) return;
    const { source, target } = pairLanguages(record.pair);
    const modelCopy = record.model.slice(0);
    const lexCopy = record.lex.slice(0);
    const vocabCopy = record.vocab.slice(0);
    await this.call(
      {
        type: "load",
        pair: record.pair,
        sourceLanguage: source,
        targetLanguage: target,
        modelName: record.modelName,
        files: { model: modelCopy, lex: lexCopy, vocab: vocabCopy },
      },
      [modelCopy, lexCopy, vocabCopy],
    );
    this.loadedPairs.add(record.pair);
  }

  async translate(pair: BergamotPair, text: string): Promise<string> {
    const result = (await this.call({ type: "translate", pair, text })) as { text?: string };
    return typeof result?.text === "string" ? result.text : "";
  }

  async unload(pair?: BergamotPair): Promise<void> {
    if (!this.worker) return;
    if (pair) {
      this.loadedPairs.delete(pair);
      await this.call({ type: "unload", pair }).catch(() => {});
      return;
    }
    this.loadedPairs.clear();
    this.initialized = false;
    this.worker.terminate();
    this.worker = null;
  }
}

class InlineBergamotHost {
  private mod: BergamotModule | null = null;
  private service: BergamotBlockingService | null = null;
  private readonly loaded = new Map<
    BergamotPair,
    { model: BergamotTranslationModel; memory: BergamotAlignedMemory[] }
  >();

  private async ensureInit(): Promise<{ mod: BergamotModule; service: BergamotBlockingService }> {
    if (this.mod && this.service) return { mod: this.mod, service: this.service };
    const mjsPath: string = "/bergamot/bergamot-translator.mjs";
    const wasmUrl = browser.runtime.getURL("/bergamot/bergamot-translator.wasm" as never);
    const [{ loadBergamot }, wasm] = await Promise.all([
      import(/* @vite-ignore */ mjsPath) as Promise<{
        loadBergamot: (opts: Record<string, unknown>) => BergamotModule;
      }>,
      fetch(wasmUrl).then((res) => {
        if (!res.ok) throw new Error(`Failed to load bergamot WASM (${res.status})`);
        return res.arrayBuffer();
      }),
    ]);
    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const mod = loadBergamot({
        INITIAL_MEMORY: 40 * 1024 * 1024,
        wasmBinary: wasm,
        print: () => {},
        printErr: () => {},
        onAbort(reason: unknown) {
          if (settled) return;
          settled = true;
          reject(new Error(`Bergamot aborted: ${String(reason)}`));
        },
        onRuntimeInitialized: () => {
          queueMicrotask(() => {
            if (settled) return;
            settled = true;
            this.mod = mod;
            this.service = new mod.BlockingService({ cacheSize: 0 });
            resolve();
          });
        },
      });
    });
    if (!this.mod || !this.service) throw new Error("Bergamot inline initialization failed");
    return { mod: this.mod, service: this.service };
  }

  async ensureLoaded(record: BergamotModelRecord): Promise<void> {
    const { mod } = await this.ensureInit();
    if (this.loaded.has(record.pair)) return;
    const { source, target } = pairLanguages(record.pair);
    const memory: BergamotAlignedMemory[] = [];
    try {
      const alloc = (buffer: ArrayBuffer, alignment: number) => {
        const mem = new mod.AlignedMemory(buffer.byteLength, alignment);
        mem.getByteArrayView().set(new Uint8Array(buffer));
        memory.push(mem);
        return mem;
      };
      const modelMem = alloc(record.model, 256);
      const lexMem = record.lex.byteLength > 0 ? alloc(record.lex, 64) : null;
      const vocabMem = alloc(record.vocab, 64);
      const vocabs = new mod.AlignedMemoryList();
      vocabs.push_back(vocabMem);
      const model = new mod.TranslationModel(
        source,
        target,
        marianConfig(record.modelName),
        modelMem,
        lexMem,
        vocabs,
        null,
      );
      vocabs.delete();
      this.loaded.set(record.pair, { model, memory });
    } catch (error) {
      for (const block of memory) {
        try { block.delete(); } catch { /* ignore */ }
      }
      throw error;
    }
  }

  async translate(pair: BergamotPair, text: string): Promise<string> {
    if (!this.mod || !this.service) throw new Error("Bergamot engine is not initialized");
    const entry = this.loaded.get(pair);
    if (!entry) throw new Error(`Model pair ${pair} is not loaded`);
    const input = new this.mod.VectorString();
    const options = new this.mod.VectorResponseOptions();
    let responses: BergamotVectorResponse | null = null;
    try {
      input.push_back(text);
      options.push_back({ qualityScores: false, alignment: false, html: false });
      responses = this.service.translate(entry.model, input, options);
      return responses.size() > 0 ? responses.get(0).getTranslatedText() : "";
    } finally {
      if (responses) responses.delete();
      options.delete();
      input.delete();
    }
  }

  async unload(pair?: BergamotPair): Promise<void> {
    const targets = pair ? [pair] : [...this.loaded.keys()];
    for (const key of targets) {
      const entry = this.loaded.get(key);
      if (!entry) continue;
      this.loaded.delete(key);
      try { entry.model.delete(); } catch { /* ignore */ }
      for (const block of entry.memory) {
        try { block.delete(); } catch { /* ignore */ }
      }
    }
  }
}

export class LocalBergamotEngine implements BergamotEngine {
  private readonly host = import.meta.env.FIREFOX
    ? new WorkerBergamotHost()
    : typeof Worker === "function"
      ? new WorkerBergamotHost()
      : new InlineBergamotHost();
  private chain: Promise<unknown> = Promise.resolve();

  constructor(private readonly backend?: StorageBackend) {}

  translate(pair: BergamotPair, text: string, signal?: AbortSignal): Promise<string | null> {
    if (signal?.aborted || !text.trim()) return Promise.resolve(null);
    const task = this.chain.then(async () => {
      if (signal?.aborted) return null;
      const record = await getBergamotPairFiles(pair, { backend: this.backend });
      if (!record || signal?.aborted) return null;
      await this.host.ensureLoaded(record);
      if (signal?.aborted) return null;
      const translated = await this.host.translate(pair, text);
      return translated.trim() || null;
    });
    this.chain = task.catch(() => null);
    return task.catch(() => null);
  }

  async unload(pair?: BergamotPair): Promise<void> {
    await this.chain.catch(() => {});
    await this.host.unload(pair);
  }
}
