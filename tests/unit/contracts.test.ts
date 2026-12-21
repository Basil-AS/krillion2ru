import { describe, expect, it } from "vitest";
import { parseDaily, parseVerdict } from "../../src/adapters/krillion/contracts";

const fixture = {
  date: "2026-01-02", dayNumber: 1, resetsAt: "2026-01-03T05:00:00Z",
  prompts: Array.from({ length: 7 }, (_, index) => ({ id: `p${index + 1}`, text: `Synthetic prompt ${index + 1}` })),
};

describe("candidate read-only contracts", () => {
  it("accepts a complete daily fixture and ignores unrelated fields", () => {
    expect(parseDaily({ ...fixture, unknown: true })).toEqual({ ok: true, value: fixture });
  });
  it("rejects malformed, impossible or timezone-free dates", () => {
    for (const invalid of [null, [], { ...fixture, date: "2026-02-30" },
      { ...fixture, dayNumber: 1.5 }, { ...fixture, resetsAt: "2026-01-03T05:00:00" }]) {
      expect(parseDaily(invalid).ok).toBe(false);
    }
  });
  it("rejects missing, duplicate and oversized prompts", () => {
    const first = fixture.prompts[0];
    for (const prompts of [[], [first], Array(7).fill(first),
      [...fixture.prompts.slice(0, 6), { id: "p7", text: "x".repeat(4097) }]]) {
      expect(parseDaily({ ...fixture, prompts }).ok).toBe(false);
    }
  });
  it("keeps the official score even if it differs from an assumed tier mapping", () => {
    expect(parseVerdict({ accepted: true, answer: "Example", tier: "rare", score: 61 })).toEqual({
      ok: true, value: { kind: "accepted", answer: "Example", tier: "rare", score: 61 },
    });
  });
  it("does not fabricate missing score or canonical answer", () => {
    expect(parseVerdict({ accepted: true, tier: "rare" })).toEqual({
      ok: true, value: { kind: "accepted", answer: null, tier: "rare", score: null },
    });
  });
  it("distinguishes rejection, correction and schema errors", () => {
    expect(parseVerdict({ accepted: false })).toEqual({ ok: true, value: { kind: "rejected" } });
    expect(parseVerdict({ accepted: false, correction: "Example" })).toEqual({
      ok: true, value: { kind: "correction", correction: "Example" },
    });
    for (const invalid of [{}, { accepted: "true" }, { accepted: true, tier: "unknown" },
      { accepted: true, tier: "rare", correction: "Example" }, { accepted: false, correction: "" },
      { accepted: true, tier: "rare", score: "60" }]) {
      expect(parseVerdict(invalid).ok).toBe(false);
    }
  });
});
