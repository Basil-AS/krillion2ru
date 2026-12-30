import { describe, expect, it } from "vitest";
import {
  clearPersistedDiagnostics,
  exportPersistedDiagnosticsJson,
  recordPersistedDiagnostic,
  RedactedDiagnostics,
} from "../../src/diagnostics/redacted";

describe("redacted diagnostics", () => {
  it("records categorical entries with minute-bucketed timestamps and strips unsafe values", () => {
    const log = new RedactedDiagnostics();
    log.record("adapter_attached", "daily", "krillion-dom-v1", "ok", Date.UTC(2026, 11, 21, 14, 35, 42));
    log.record("provider_timeout", "daily", "krillion-dom-v1", "Секретный черновик ?token=123", Date.UTC(2026, 11, 21, 14, 36, 12));
    const entries = log.snapshot();
    expect(entries).toHaveLength(2);
    expect(entries[0]).toEqual({
      tsBucket: "2026-12-21T14:35:00Z",
      code: "adapter_attached",
      mode: "daily",
      contractVersion: "krillion-dom-v1",
      detail: "ok",
    });
    expect(entries[1]?.detail).toBe("redacted");
    const json = log.exportJson(Date.UTC(2026, 11, 21, 14, 37, 55));
    expect(json).not.toContain("Секретный");
    expect(json).not.toContain("token=123");
    expect(JSON.parse(json)).toMatchObject({ schemaVersion: 1, redacted: true });
    log.clear();
    expect(log.snapshot()).toHaveLength(0);
  });

  it("caps stored entries at 50", () => {
    const log = new RedactedDiagnostics();
    for (let i = 0; i < 75; i += 1) {
      log.record("handoff_applied", "daily", "v1", `n-${i}`);
    }
    expect(log.snapshot()).toHaveLength(50);
    expect(log.snapshot()[0]?.detail).toBe("n-25");
  });

  it("persists redacted diagnostic entries to storage.local and exports them", async () => {
    const store = new Map<string, unknown>();
    const storage = {
      get: async (key: string) => ({ [key]: store.get(key) }),
      set: async (items: Record<string, unknown>) => {
        for (const [k, v] of Object.entries(items)) store.set(k, v);
      },
    };
    await clearPersistedDiagnostics(storage);
    await recordPersistedDiagnostic(storage, "bergamot_download_started", "background", "bergamot-v0.6.0", "ru-en");
    await recordPersistedDiagnostic(storage, "bergamot_download_failed", "background", "bergamot-v0.6.0", "http_error_403");
    const exported = JSON.parse(await exportPersistedDiagnosticsJson(storage)) as {
      redacted: boolean;
      entries: Array<{ code: string; detail?: string }>;
    };
    expect(exported.redacted).toBe(true);
    expect(exported.entries).toHaveLength(2);
    expect(exported.entries[0]?.code).toBe("bergamot_download_started");
    expect(exported.entries[1]?.detail).toBe("http_error_403");
  });
});
