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
  | "settings_reset";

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

const MAX_ENTRIES = 50;
const SAFE_TOKEN = /^[a-z0-9._:/-]{1,64}$/i;

function sanitizeToken(value: string, fallback: string): string {
  const trimmed = value.trim();
  return SAFE_TOKEN.test(trimmed) ? trimmed : fallback;
}

function minuteBucket(now: number): string {
  const iso = new Date(now).toISOString();
  return `${iso.slice(0, 16)}:00Z`;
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
    const entry: DiagnosticEntry = {
      tsBucket: minuteBucket(now),
      code,
      mode: sanitizeToken(mode, "unknown"),
      contractVersion: sanitizeToken(contractVersion, "unknown"),
      ...(detail !== undefined ? { detail: sanitizeToken(detail, "redacted") } : {}),
    };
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
