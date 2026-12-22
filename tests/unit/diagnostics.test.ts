import { describe, expect, it } from "vitest";
import { RedactedDiagnostics } from "../../src/diagnostics/redacted";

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
});
