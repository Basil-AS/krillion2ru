// Redacted, categorical local diagnostics. Never store user drafts, questions,
// URLs with query strings, account IDs, tokens or raw provider responses.
export type DiagnosticCode =
  | "adapter_attached"
  | "adapter_detached"
  | "adapter_fault_isolated"
  | "contract_mismatch"
  | "provider_timeout"
  | "provider_unavailable"
  | "provider_circuit_open"
  | "handoff_applied"
  | "review_exported"
  | "settings_reset"
  | "bergamot_download_started"
  | "bergamot_download_done"
  | "bergamot_download_failed"
  | "bergamot_permission_denied";

export type DiagnosticEntry = Readonly<{
  tsBucket: string;
  code: DiagnosticCode;
  mode: string;
  contractVersion: string;
  detail?: string;
}>;

export type DiagnosticExport = Readonly<{
  schemaVersion: 1;
  exportedAt: string;
  redacted: true;
  entries: readonly DiagnosticEntry[];
}>;

export const DIAGNOSTICS_STORAGE_KEY = "krillion2ru.diagnostics.v1";

const MAX_ENTRIES = 50;
const SAFE_TOKEN = /^[a-z0-9._:/-]{1,64}$/i;
const VALID_CODES = new Set<DiagnosticCode>([
  "adapter_attached",
  "adapter_detached",
  "adapter_fault_isolated",
  "contract_mismatch",
  "provider_timeout",
  "provider_unavailable",
  "provider_circuit_open",
  "handoff_applied",
  "review_exported",
  "settings_reset",
  "bergamot_download_started",
  "bergamot_download_done",
  "bergamot_download_failed",
  "bergamot_permission_denied",
]);

function sanitizeToken(value: string, fallback: string): string {
  const trimmed = value.trim();
  return SAFE_TOKEN.test(trimmed) ? trimmed : fallback;
}

function minuteBucket(now: number): string {
  const iso = new Date(now).toISOString();
  return `${iso.slice(0, 16)}:00Z`;
}

function makeEntry(
  code: DiagnosticCode,
  mode: string,
  contractVersion = "krillion-dom-v1",
  detail?: string,
  now = Date.now(),
): DiagnosticEntry {
  return {
    tsBucket: minuteBucket(now),
    code,
    mode: sanitizeToken(mode, "unknown"),
    contractVersion: sanitizeToken(contractVersion, "unknown"),
    ...(detail !== undefined ? { detail: sanitizeToken(detail, "redacted") } : {}),
  };
}

function sanitizeStoredEntries(raw: unknown): DiagnosticEntry[] {
  if (!Array.isArray(raw)) return [];
  const valid: DiagnosticEntry[] = [];
  for (const item of raw) {
    if (typeof item !== "object" || item === null) continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.code !== "string" || !VALID_CODES.has(rec.code as DiagnosticCode)) continue;
    const tsBucket = typeof rec.tsBucket === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00Z$/.test(rec.tsBucket)
      ? rec.tsBucket
      : minuteBucket(Date.now());
    const mode = typeof rec.mode === "string" ? sanitizeToken(rec.mode, "unknown") : "unknown";
    const contractVersion = typeof rec.contractVersion === "string"
      ? sanitizeToken(rec.contractVersion, "unknown")
      : "unknown";
    const detail = typeof rec.detail === "string" ? sanitizeToken(rec.detail, "redacted") : undefined;
    valid.push({ tsBucket, code: rec.code as DiagnosticCode, mode, contractVersion, ...(detail ? { detail } : {}) });
  }
  return valid.slice(-MAX_ENTRIES);
}

export class RedactedDiagnostics {
  private readonly entries: DiagnosticEntry[] = [];

  record(
    code: DiagnosticCode,
    mode: string,
    contractVersion = "krillion-dom-v1",
    detail?: string,
    now = Date.now(),
  ): void {
    const entry = makeEntry(code, mode, contractVersion, detail, now);
    this.entries.push(entry);
    if (this.entries.length > MAX_ENTRIES) {
      this.entries.splice(0, this.entries.length - MAX_ENTRIES);
    }
  }

  snapshot(): readonly DiagnosticEntry[] {
    return this.entries.map((entry) => ({ ...entry }));
  }

  exportJson(now = Date.now()): string {
    const payload: DiagnosticExport = {
      schemaVersion: 1,
      exportedAt: minuteBucket(now),
      redacted: true,
      entries: this.snapshot(),
    };
    return JSON.stringify(payload, null, 2);
  }

  clear(): void {
    this.entries.length = 0;
  }
}

export const diagnostics = new RedactedDiagnostics();

export interface DiagnosticsStorageArea {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
}

export async function recordPersistedDiagnostic(
  storage: DiagnosticsStorageArea | undefined,
  code: DiagnosticCode,
  mode: string,
  contractVersion = "krillion-dom-v1",
  detail?: string,
  now = Date.now(),
): Promise<void> {
  diagnostics.record(code, mode, contractVersion, detail, now);
  if (!storage) return;
  try {
    const stored = await storage.get(DIAGNOSTICS_STORAGE_KEY);
    const list = sanitizeStoredEntries(stored[DIAGNOSTICS_STORAGE_KEY]);
    list.push(makeEntry(code, mode, contractVersion, detail, now));
    await storage.set({ [DIAGNOSTICS_STORAGE_KEY]: list.slice(-MAX_ENTRIES) });
  } catch {
    // Non-fatal: diagnostics must never break primary workflows.
  }
}

export async function loadPersistedDiagnostics(
  storage: DiagnosticsStorageArea | undefined,
): Promise<readonly DiagnosticEntry[]> {
  if (!storage) return diagnostics.snapshot();
  try {
    const stored = await storage.get(DIAGNOSTICS_STORAGE_KEY);
    const persisted = sanitizeStoredEntries(stored[DIAGNOSTICS_STORAGE_KEY]);
    if (persisted.length > 0) return persisted;
  } catch {
    // Fall back to in-memory snapshot.
  }
  return diagnostics.snapshot();
}

export async function exportPersistedDiagnosticsJson(
  storage: DiagnosticsStorageArea | undefined,
  now = Date.now(),
): Promise<string> {
  const entries = await loadPersistedDiagnostics(storage);
  const payload: DiagnosticExport = {
    schemaVersion: 1,
    exportedAt: minuteBucket(now),
    redacted: true,
    entries,
  };
  return JSON.stringify(payload, null, 2);
}

export async function clearPersistedDiagnostics(
  storage: DiagnosticsStorageArea | undefined,
): Promise<void> {
  diagnostics.clear();
  if (!storage) return;
  try {
    await storage.set({ [DIAGNOSTICS_STORAGE_KEY]: [] });
  } catch {
    // ignore
  }
}
