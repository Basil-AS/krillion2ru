// Pinned Mozilla Translations GCS model registry for RU<->EN offline Bergamot inference.
// Downloads are strictly opt-in (explicit user action + optional host permission),
// decompressed with native DecompressionStream("gzip"), and verified by SHA-256 before storage.

import {
  type BergamotModelRecord,
  type BergamotPair,
  saveBergamotPairFiles,
  type StorageBackend,
} from "../storage/idb";

export const BERGAMOT_MODEL_ORIGIN =
  "https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/*";
export const BERGAMOT_MODEL_BASE_URL =
  "https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/";

export type PinnedModelFile = Readonly<{
  path: string;
  filename: string;
  uncompressedSize: number;
  uncompressedSha256: string;
}>;

export type PinnedPairSpec = Readonly<{
  pair: BergamotPair;
  sourceLanguage: "ru" | "en";
  targetLanguage: "ru" | "en";
  architecture: "base-memory";
  modelName: string;
  model: PinnedModelFile;
  lex: PinnedModelFile;
  vocab: PinnedModelFile;
}>;

export const PINNED_BERGAMOT_MODELS: Readonly<Record<BergamotPair, PinnedPairSpec>> = {
  "ru-en": {
    pair: "ru-en",
    sourceLanguage: "ru",
    targetLanguage: "en",
    architecture: "base-memory",
    modelName: "model.ruen.intgemm.alphas.bin",
    model: {
      path: "models/ru-en/next26_RSpwfHrcSUC_rKTnhOEXzw/exported/model.ruen.intgemm.alphas.bin.gz",
      filename: "model.ruen.intgemm.alphas.bin",
      uncompressedSize: 31561787,
      uncompressedSha256: "aa0efa194b3dbd2da129ba0b8db8ef139126cb0914e57072f62061294746f1e2",
    },
    lex: {
      path: "models/ru-en/next26_RSpwfHrcSUC_rKTnhOEXzw/exported/lex.50.50.ruen.s2t.bin.gz",
      filename: "lex.50.50.ruen.s2t.bin",
      uncompressedSize: 4397908,
      uncompressedSha256: "c944e753f298bbdf6506388de7257fb48cbd12c83e2807e2c284fc323771895b",
    },
    vocab: {
      path: "models/ru-en/next26_RSpwfHrcSUC_rKTnhOEXzw/exported/vocab.ruen.spm.gz",
      filename: "vocab.ruen.spm",
      uncompressedSize: 952371,
      uncompressedSha256: "de8af5f87e231ee4016cec4bb482e6b584cb1ca34dcb624fc7b8398f25bb35df",
    },
  },
  "en-ru": {
    pair: "en-ru",
    sourceLanguage: "en",
    targetLanguage: "ru",
    architecture: "base-memory",
    modelName: "model.enru.intgemm.alphas.bin",
    model: {
      path: "models/en-ru/retrain_base-memory_KJ23-iDVTcymG1ZldWY17w/exported/model.enru.intgemm.alphas.bin.gz",
      filename: "model.enru.intgemm.alphas.bin",
      uncompressedSize: 31561787,
      uncompressedSha256: "184cb5cda528eeefc0f75f5d0035d787b71d74af135e3c5608d01ae02ecfb920",
    },
    lex: {
      path: "models/en-ru/retrain_base-memory_KJ23-iDVTcymG1ZldWY17w/exported/lex.50.50.enru.s2t.bin.gz",
      filename: "lex.50.50.enru.s2t.bin",
      uncompressedSize: 2774540,
      uncompressedSha256: "4d91839726b960e70b6d05c53d0cffd16262832b1c0e1ea99d66f412dcc6a239",
    },
    vocab: {
      path: "models/en-ru/retrain_base-memory_KJ23-iDVTcymG1ZldWY17w/exported/vocab.enru.spm.gz",
      filename: "vocab.enru.spm",
      uncompressedSize: 904455,
      uncompressedSha256: "56ee63e14e8cb926c394242adc3ed7cc602644c3d33058cff2ce2959d52a6258",
    },
  },
};

export function bergamotDownloadPermissions(): { origins: string[] } {
  // Static model weights do not transmit website content or user input.
  return { origins: [BERGAMOT_MODEL_ORIGIN] };
}

export async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export function isGzipBytes(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 2) return false;
  const view = new Uint8Array(buffer, 0, 2);
  return view[0] === 0x1f && view[1] === 0x8b;
}

export async function maybeGunzip(buffer: ArrayBuffer): Promise<ArrayBuffer> {
  if (!isGzipBytes(buffer)) return buffer;
  const stream = new Blob([buffer])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).arrayBuffer();
}

async function verifyArtifact(
  raw: ArrayBuffer,
  spec: PinnedModelFile,
): Promise<Readonly<{ buffer: ArrayBuffer; sha256: string }>> {
  const decompressed = await maybeGunzip(raw);
  if (decompressed.byteLength !== spec.uncompressedSize) {
    throw new Error(
      `Size mismatch for ${spec.filename}: expected ${spec.uncompressedSize}, got ${decompressed.byteLength}`,
    );
  }
  const actualHash = await sha256Hex(decompressed);
  if (actualHash !== spec.uncompressedSha256) {
    throw new Error(`SHA-256 mismatch for ${spec.filename}`);
  }
  return { buffer: decompressed, sha256: actualHash };
}

export type DownloadProgress = Readonly<{
  pair: BergamotPair;
  stage: "model" | "lex" | "vocab" | "saving" | "done";
}>;

export async function downloadAndInstallBergamotPair(
  pair: BergamotPair,
  options?: {
    fetchImpl?: typeof fetch;
    backend?: StorageBackend;
    signal?: AbortSignal;
    onProgress?: (progress: DownloadProgress) => void;
    specOverride?: PinnedPairSpec;
  },
): Promise<BergamotModelRecord> {
  const spec = options?.specOverride ?? PINNED_BERGAMOT_MODELS[pair];
  const fetchImpl = options?.fetchImpl ?? globalThis.fetch;

  const fetchAndVerify = async (stage: "model" | "lex" | "vocab", file: PinnedModelFile) => {
    options?.onProgress?.({ pair, stage });
    const response = await fetchImpl(`${BERGAMOT_MODEL_BASE_URL}${file.path}`, {
      signal: options?.signal,
    });
    if (!response.ok) {
      throw new Error(`Model download failed (${response.status}) for ${file.filename}`);
    }
    const raw = await response.arrayBuffer();
    return verifyArtifact(raw, file);
  };

  const model = await fetchAndVerify("model", spec.model);
  const lex = await fetchAndVerify("lex", spec.lex);
  const vocab = await fetchAndVerify("vocab", spec.vocab);

  options?.onProgress?.({ pair, stage: "saving" });
  const record: BergamotModelRecord = {
    pair,
    modelName: spec.modelName,
    architecture: spec.architecture,
    model: model.buffer,
    lex: lex.buffer,
    vocab: vocab.buffer,
    hashes: {
      model: model.sha256,
      lex: lex.sha256,
      vocab: vocab.sha256,
    },
    totalBytes: model.buffer.byteLength + lex.buffer.byteLength + vocab.buffer.byteLength,
    installedAt: Date.now(),
  };
  await saveBergamotPairFiles(record, { backend: options?.backend });
  options?.onProgress?.({ pair, stage: "done" });
  return record;
}

export type LocalImportInput = Readonly<{
  pair: BergamotPair;
  model: ArrayBuffer;
  lex: ArrayBuffer;
  vocab: ArrayBuffer;
}>;

export async function importLocalBergamotPair(
  input: LocalImportInput,
  options?: { backend?: StorageBackend; specOverride?: PinnedPairSpec },
): Promise<BergamotModelRecord> {
  const spec = options?.specOverride ?? PINNED_BERGAMOT_MODELS[input.pair];
  const model = await verifyArtifact(input.model, spec.model);
  const lex = await verifyArtifact(input.lex, spec.lex);
  const vocab = await verifyArtifact(input.vocab, spec.vocab);
  const record: BergamotModelRecord = {
    pair: input.pair,
    modelName: spec.modelName,
    architecture: spec.architecture,
    model: model.buffer,
    lex: lex.buffer,
    vocab: vocab.buffer,
    hashes: {
      model: model.sha256,
      lex: lex.sha256,
      vocab: vocab.sha256,
    },
    totalBytes: model.buffer.byteLength + lex.buffer.byteLength + vocab.buffer.byteLength,
    installedAt: Date.now(),
  };
  await saveBergamotPairFiles(record, { backend: options?.backend });
  return record;
}
