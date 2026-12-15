import { describe, expect, it } from "vitest";
import { translateQuestion } from "../../src/i18n/questions";

describe("complete question templates", () => {
  it("localizes reviewed phrases and classifies context", () => {
    expect(translateQuestion("Name a country?")).toEqual({ text: "Назовите страну?", category: "country" });
    expect(translateQuestion("Name a movie")).toEqual({ text: "Назовите фильм", category: "film" });
  });
  it("preserves the full vote requirement", () => {
    expect(translateQuestion("Name a movie starring a woman (2,000+ IMDb votes)")).toEqual({
      text: "Назовите фильм с женщиной в главной роли (не менее 2,000 голосов на IMDb)", category: "film",
    });
  });
  it("never drops an unknown restriction or English-specific requirement", () => {
    for (const prompt of [
      "Name a country outside Europe", "Name a language that doesn't end in -ish",
      "Name a movie (500 votes)", "Name a movie without dialogue",
      "Name an animal with four letters", "Name a movie starring a woman (2,000+ IMDb votes) except sequels",
      "", "x".repeat(4097),
    ]) expect(translateQuestion(prompt)).toBeNull();
  });
});
