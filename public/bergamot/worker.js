/* Dedicated Web Worker for Mozilla Bergamot v0.6.0 (MPL-2.0) on Gecko/Firefox. */
/* global loadBergamot, importScripts */

importScripts("bergamot-translator.js");

const ALIGNMENTS = { model: 256, lex: 64, vocab: 64 };
const MAX_MODELS = 2;

let bergamot = null;
let service = null;
const loaded = new Map();

function marianConfig(modelName) {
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

function init(wasmBinary) {
  if (bergamot) return Promise.resolve();
  return new Promise((resolve, reject) => {
    let settled = false;
    const mod = loadBergamot({
      INITIAL_MEMORY: 40 * 1024 * 1024,
      wasmBinary,
      print: () => {},
      printErr: () => {},
      onAbort(reason) {
        if (settled) return;
        settled = true;
        reject(new Error(`Bergamot aborted: ${String(reason)}`));
      },
      onRuntimeInitialized() {
        queueMicrotask(() => {
          if (settled) return;
          settled = true;
          bergamot = mod;
          service = new mod.BlockingService({ cacheSize: 0 });
          resolve();
        });
      },
    });
  });
}

function dropPair(pair) {
  const entry = loaded.get(pair);
  if (!entry) return;
  loaded.delete(pair);
  try { entry.model.delete(); } catch { /* ignore */ }
  for (const block of entry.memory) {
    try { block.delete(); } catch { /* ignore */ }
  }
}

function loadPair(pair, sourceLanguage, targetLanguage, modelName, files) {
  if (!bergamot || !service) throw new Error("Bergamot engine is not initialized");
  if (loaded.has(pair)) return;
  while (loaded.size >= MAX_MODELS) {
    const oldest = loaded.keys().next().value;
    if (!oldest) break;
    dropPair(oldest);
  }
  const memory = [];
  try {
    const alloc = (type, buffer) => {
      const mem = new bergamot.AlignedMemory(buffer.byteLength, ALIGNMENTS[type]);
      mem.getByteArrayView().set(new Uint8Array(buffer));
      memory.push(mem);
      return mem;
    };
    const modelMem = alloc("model", files.model);
    const lexMem = files.lex ? alloc("lex", files.lex) : null;
    const vocabMem = alloc("vocab", files.vocab);
    const vocabs = new bergamot.AlignedMemoryList();
    vocabs.push_back(vocabMem);
    const model = new bergamot.TranslationModel(
      sourceLanguage,
      targetLanguage,
      marianConfig(modelName),
      modelMem,
      lexMem,
      vocabs,
      null,
    );
    vocabs.delete();
    loaded.set(pair, { model, memory });
  } catch (error) {
    for (const block of memory) {
      try { block.delete(); } catch { /* ignore */ }
    }
    throw error;
  }
}

function translateText(pair, text) {
  if (!bergamot || !service) throw new Error("Bergamot engine is not initialized");
  const entry = loaded.get(pair);
  if (!entry) throw new Error(`Model pair ${pair} is not loaded`);
  const input = new bergamot.VectorString();
  const options = new bergamot.VectorResponseOptions();
  let responses = null;
  try {
    input.push_back(text);
    options.push_back({ qualityScores: false, alignment: false, html: false });
    responses = service.translate(entry.model, input, options);
    return responses.size() > 0 ? responses.get(0).getTranslatedText() : "";
  } finally {
    if (responses) responses.delete();
    options.delete();
    input.delete();
  }
}

self.onmessage = async (event) => {
  const msg = event.data;
  try {
    if (msg.type === "init") {
      await init(msg.wasm);
      self.postMessage({ id: msg.id, ok: true, result: { ready: true } });
    } else if (msg.type === "load") {
      loadPair(msg.pair, msg.sourceLanguage, msg.targetLanguage, msg.modelName, msg.files);
      self.postMessage({ id: msg.id, ok: true, result: { pair: msg.pair } });
    } else if (msg.type === "translate") {
      const text = translateText(msg.pair, msg.text);
      self.postMessage({ id: msg.id, ok: true, result: { text } });
    } else if (msg.type === "unload") {
      if (msg.pair) dropPair(msg.pair);
      else for (const key of [...loaded.keys()]) dropPair(key);
      self.postMessage({ id: msg.id, ok: true, result: { unloaded: true } });
    } else {
      throw new Error(`Unknown worker message: ${String(msg.type)}`);
    }
  } catch (error) {
    self.postMessage({
      id: msg.id,
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
};
