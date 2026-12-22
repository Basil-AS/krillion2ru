import { describe, expect, it } from "vitest";
import { translateVerdictPhrase } from "../../src/adapters/krillion/verdict";

describe("official verdict and correction localization", () => {
  it("localizes exact status phrases while preserving whitespace", () => {
    expect(translateVerdictPhrase("  Not in the catch ")).toBe("  Нет в списке ответов ");
    expect(translateVerdictPhrase("Already guessed")).toBe("Уже было названо");
    expect(translateVerdictPhrase("Time's up")).toBe("Время вышло");
    expect(translateVerdictPhrase("Accepted")).toBe("Принято");
    expect(translateVerdictPhrase("Rejected")).toBe("Отклонено");
  });

  it("preserves canonical English correction targets untouched", () => {
    expect(translateVerdictPhrase("Did you mean: Brave?")).toBe("Возможно, вы имели в виду: Brave?");
    expect(translateVerdictPhrase("Auto-corrected to Spirited Away")).toBe("Автоисправление: Spirited Away");
    expect(translateVerdictPhrase("Corrected to Some Like It Hot")).toBe("Исправлено на Some Like It Hot");
  });

  it("never alters unknown text, rarity tiers, or scores", () => {
    for (const untouched of ["krillion", "deepcut", "85", "Brave", "Custom server message", "x".repeat(600)]) {
      expect(translateVerdictPhrase(untouched)).toBe(untouched);
    }
  });
});
