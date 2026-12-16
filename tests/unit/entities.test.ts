import { describe, expect, it } from "vitest";
import { LocalEntityIndex, resolveLocalAnswer } from "../../src/entities/local";

describe("local contextual entity resolution", () => {
  it("maps regional film titles, not literal translations", () => {
    expect(resolveLocalAnswer("  ХРАБРАЯ   СЕРДЦЕМ ", "film")).toEqual({ kind: "ready", equivalent: "Brave" });
    expect(resolveLocalAnswer("Унесенные призраками", "film")).toEqual({ kind: "ready", equivalent: "Spirited Away" });
  });
  it("keeps context and never generates answers for incomplete input", () => {
    for (const [draft, category] of [["Храбрая сердцем", "animal"], ["Храбрая", "film"], ["Франция", "general"], ["неизвестно", "film"]] as const) {
      expect(resolveLocalAnswer(draft, category)).toEqual({ kind: "unavailable" });
    }
  });
  it("does not select a film with an ambiguous regional title", () => {
    expect(resolveLocalAnswer("Крепкий орешек", "film")).toEqual({ kind: "ambiguous" });
    expect(resolveLocalAnswer("Крепкий орешек (1988)", "film")).toEqual({ kind: "ready", equivalent: "Die Hard (1988)" });
    expect(resolveLocalAnswer("Крепкий орешек (2001)", "film")).toEqual({ kind: "unavailable" });
  });
  it("handles ordinary language names and does not conflate types", () => {
    expect(resolveLocalAnswer("французский язык", "language")).toEqual({ kind: "ready", equivalent: "French" });
    expect(resolveLocalAnswer("Франция", "country")).toEqual({ kind: "ready", equivalent: "France" });
    expect(resolveLocalAnswer("Франция", "language")).toEqual({ kind: "unavailable" });
  });
  it("keeps normalized collisions ambiguous even with identical English labels", () => {
    const index = new LocalEntityIndex([
      { category: "film", ru: "Ёлка", en: "Tree", year: 2000, source: "https://example.com/a" },
      { category: "film", ru: "Елка", en: "Tree", year: 2001, source: "https://example.com/b" },
    ]);
    expect(index.resolve("елка", "film")).toEqual({ kind: "ambiguous" });
  });
});
