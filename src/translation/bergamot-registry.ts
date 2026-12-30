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
  compressedSize?: number;
  uncompressedSize: number;
  uncompressedSha256: string;
}>;

export type BergamotErrorCode =
  | "permission_denied"
  | "http_error"
  | "network_error"
  | "size_mismatch"
  | "sha256_mismatch"
  | "decompress_error"
  | "storage_error"
  | "aborted";

export class BergamotDownloadError extends Error {
  readonly code: BergamotErrorCode;
  readonly httpStatus?: number;

  constructor(code: BergamotErrorCode, message: string, httpStatus?: number) {
    super(message);
    this.name = "BergamotDownloadError";
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

export function describeBergamotError(code: BergamotErrorCode, httpStatus?: number): string {
  switch (code) {
    case "permission_denied":
      return "Нет разрешения на доступ к storage.googleapis.com — откройте «Ключи и настройки» и подтвердите доступ";
    case "http_error":
      return `Сервер моделей Mozilla вернул ошибку HTTP ${httpStatus ?? "неизвестно"}`;
    case "network_error":
      return "Сетевая ошибка при загрузке моделей (проверьте интернет, VPN или блокировщик)";
    case "size_mismatch":
      return "Размер загруженного файла не совпал с контрольной суммой — повторите загрузку";
    case "sha256_mismatch":
      return "Контрольная сумма SHA-256 не совпала — файл повреждён, повторите загрузку";
    case "decompress_error":
      return "Не удалось распаковать архив модели — повторите загрузку";
    case "storage_error":
      return "Не удалось сохранить модель в браузере (возможно, не хватает свободного места на диске)";
    case "aborted":
      return "Загрузка офлайн-моделей отменена";
  }
}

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
      compressedSize: 22805722,
      uncompressedSize: 31561787,
      uncompressedSha256: "aa0efa194b3dbd2da129ba0b8db8ef139126cb0914e57072f62061294746f1e2",
    },
    lex: {
      path: "models/ru-en/next26_RSpwfHrcSUC_rKTnhOEXzw/exported/lex.50.50.ruen.s2t.bin.gz",
      filename: "lex.50.50.ruen.s2t.bin",
      compressedSize: 2139703,
      uncompressedSize: 4397908,
      uncompressedSha256: "c944e753f298bbdf6506388de7257fb48cbd12c83e2807e2c284fc323771895b",
    },
    vocab: {
      path: "models/ru-en/next26_RSpwfHrcSUC_rKTnhOEXzw/exported/vocab.ruen.spm.gz",
      filename: "vocab.ruen.spm",
      compressedSize: 441622,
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
      compressedSize: 21988864,
      uncompressedSize: 31561787,
      uncompressedSha256: "184cb5cda528eeefc0f75f5d0035d787b71d74af135e3c5608d01ae02ecfb920",
    },
    lex: {
      path: "models/en-ru/retrain_base-memory_KJ23-iDVTcymG1ZldWY17w/exported/lex.50.50.enru.s2t.bin.gz",
      filename: "lex.50.50.enru.s2t.bin",
      compressedSize: 1378563,
      uncompressedSize: 2774540,
      uncompressedSha256: "4d91839726b960e70b6d05c53d0cffd16262832b1c0e1ea99d66f412dcc6a239",
    },
    vocab: {
      path: "models/en-ru/retrain_base-memory_KJ23-iDVTcymG1ZldWY17w/exported/vocab.enru.spm.gz",
      filename: "vocab.enru.spm",
      compressedSize: 419005,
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
  try {
    const stream = new Blob([buffer])
      .stream()
      .pipeThrough(new DecompressionStream("gzip"));
    return await new Response(stream).arrayBuffer();
  } catch (error) {
    throw new BergamotDownloadError(
      "decompress_error",
      `Failed to decompress gzip artifact: ${error instanceof Error ? error.message : "unknown"}`,
    );
  }
}

async function verifyArtifact(
  raw: ArrayBuffer,
  spec: PinnedModelFile,
): Promise<Readonly<{ buffer: ArrayBuffer; sha256: string }>> {
  const decompressed = await maybeGunzip(raw);
  if (decompressed.byteLength !== spec.uncompressedSize) {
    throw new BergamotDownloadError(
      "size_mismatch",
      `Size mismatch for ${spec.filename}: expected ${spec.uncompressedSize}, got ${decompressed.byteLength}`,
    );
  }
  const actualHash = await sha256Hex(decompressed);
  if (actualHash !== spec.uncompressedSha256) {
    throw new BergamotDownloadError("sha256_mismatch", `SHA-256 mismatch for ${spec.filename}`);
  }
  return { buffer: decompressed, sha256: actualHash };
}

export type DownloadProgress = Readonly<{
  pair: BergamotPair;
  stage: "model" | "lex" | "vocab" | "verifying" | "saving" | "done";
  loadedBytes?: number;
  totalBytes?: number;
  percent?: number;
}>;

async function readResponseWithProgress(
  response: Response,
  expectedBytes: number,
  signal: AbortSignal | undefined,
  onChunk: (loaded: number, total: number) => void,
): Promise<ArrayBuffer> {
  const headerLen = Number(response.headers?.get("content-length") ?? 0);
  const total = Number.isFinite(headerLen) && headerLen > 0 ? headerLen : expectedBytes;
  if (!response.body || typeof response.body.getReader !== "function") {
    const buf = await response.arrayBuffer();
    onChunk(buf.byteLength, Math.max(total, buf.byteLength));
    return buf;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  let lastEmit = 0;
  onChunk(0, total);
  try {
    for (;;) {
      if (signal?.aborted) {
        await reader.cancel().catch(() => {});
        throw new BergamotDownloadError("aborted", "Download aborted");
      }
      const { done, value } = await reader.read();
      if (done) break;
      if (value && value.byteLength > 0) {
        chunks.push(value);
        loaded += value.byteLength;
        const now = Date.now();
        if (now - lastEmit >= 120) {
          lastEmit = now;
          onChunk(loaded, Math.max(total, loaded));
        }
      }
    }
  } catch (error) {
    if (error instanceof BergamotDownloadError) throw error;
    if (signal?.aborted) throw new BergamotDownloadError("aborted", "Download aborted");
    throw new BergamotDownloadError(
      "network_error",
      `Stream read failed: ${error instanceof Error ? error.message : "unknown"}`,
    );
  }
  const merged = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  onChunk(loaded, Math.max(total, loaded));
  return merged.buffer;
}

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
  const totalExpected =
    (spec.model.compressedSize ?? spec.model.uncompressedSize) +
    (spec.lex.compressedSize ?? spec.lex.uncompressedSize) +
    (spec.vocab.compressedSize ?? spec.vocab.uncompressedSize);
  let completedFilesBytes = 0;

  const fetchAndVerify = async (stage: "model" | "lex" | "vocab", file: PinnedModelFile) => {
    const expectedFileBytes = file.compressedSize ?? file.uncompressedSize;
    const emit = (fileLoaded: number, fileTotal: number) => {
      const loadedBytes = completedFilesBytes + fileLoaded;
      const totalBytes = Math.max(totalExpected, completedFilesBytes + fileTotal);
      const percent = totalBytes > 0 ? Math.min(99, Math.round((loadedBytes / totalBytes) * 100)) : 0;
      options?.onProgress?.({ pair, stage, loadedBytes, totalBytes, percent });
    };
    emit(0, expectedFileBytes);
    let response: Response;
    try {
      response = await fetchImpl(`${BERGAMOT_MODEL_BASE_URL}${file.path}`, {
        signal: options?.signal,
      });
    } catch (error) {
      if (options?.signal?.aborted) {
        throw new BergamotDownloadError("aborted", "Download aborted");
      }
      throw new BergamotDownloadError(
        "network_error",
        `Network error downloading ${file.filename}: ${error instanceof Error ? error.message : "unknown"}`,
      );
    }
    if (!response.ok) {
      throw new BergamotDownloadError(
        "http_error",
        `Model download failed (${response.status}) for ${file.filename}`,
        response.status,
      );
    }
    const raw = await readResponseWithProgress(response, expectedFileBytes, options?.signal, emit);
    completedFilesBytes += raw.byteLength;
    options?.onProgress?.({
      pair,
      stage: "verifying",
      loadedBytes: completedFilesBytes,
      totalBytes: Math.max(totalExpected, completedFilesBytes),
      percent: Math.min(99, Math.round((completedFilesBytes / Math.max(totalExpected, completedFilesBytes)) * 100)),
    });
    return verifyArtifact(raw, file);
  };

  const model = await fetchAndVerify("model", spec.model);
  const lex = await fetchAndVerify("lex", spec.lex);
  const vocab = await fetchAndVerify("vocab", spec.vocab);

  options?.onProgress?.({
    pair,
    stage: "saving",
    loadedBytes: completedFilesBytes,
    totalBytes: completedFilesBytes,
    percent: 99,
  });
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
  try {
    await saveBergamotPairFiles(record, { backend: options?.backend });
  } catch (error) {
    throw new BergamotDownloadError(
      "storage_error",
      `Failed to save model ${pair}: ${error instanceof Error ? error.message : "unknown"}`,
    );
  }
  options?.onProgress?.({
    pair,
    stage: "done",
    loadedBytes: completedFilesBytes,
    totalBytes: completedFilesBytes,
    percent: 100,
  });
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
