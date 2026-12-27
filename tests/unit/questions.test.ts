import { describe, expect, it } from "vitest";
import { translateQuestion } from "../../src/i18n/questions";

describe("complete question templates", () => {
  it("localizes reviewed phrases and classifies context", () => {
    expect(translateQuestion("Name a country?")).toEqual({ text: "Назовите страну?", category: "country" });
    expect(translateQuestion("Name a movie")).toEqual({ text: "Назовите фильм", category: "film" });
  });
  it("uses domain terminology and preserves the complete cheese-equivalence restriction", () => {
    for (const prompt of ["Name a type of engineering", "Name a branch of engineering", "Name a field of engineering", "Name an engineering discipline"]) {
      expect(translateQuestion(prompt)).toEqual({ text: "Назовите направление инженерного дела", category: "science" });
    }
    for (const prompt of ["Name a food you'd grate (kinds of cheese count once)", "Name a food you’d grate (kinds of cheese count once)", "Name a food you would grate (kinds of cheese count once)"]) {
      expect(translateQuestion(prompt)).toEqual({
        text: "Назовите продукт, который натирают на тёрке (все виды сыра считаются одним ответом)",
        category: "food",
      });
    }
    expect(translateQuestion("Name a type of engineering except mechanical")).toBeNull();
    expect(translateQuestion("Name a food you'd grate (kinds of cheese count once) except carrots")).toBeNull();
  });
  it("preserves reviewed exclusions and date restrictions", () => {
    expect(translateQuestion("Name a landlocked country")).toEqual({ text: "Назовите страну без выхода к морю", category: "country" });
    expect(translateQuestion("Name a film released before 1980")).toEqual({ text: "Назовите фильм, выпущенный до 1980 года", category: "film" });
    expect(translateQuestion("Name a non-fiction book")).toEqual({ text: "Назовите нехудожественную книгу", category: "general" });
    expect(translateQuestion("Name a landlocked country except in Europe")).toBeNull();
  });
  it("preserves the full vote requirement", () => {
    expect(translateQuestion("Name a movie starring a woman (2,000+ IMDb votes)")).toEqual({
      text: "Назовите фильм с женщиной в главной роли (не менее 2,000 голосов на IMDb)", category: "film",
    });
  });
  it("preserves a nationality suffix and its original English example", () => {
    expect(translateQuestion("Name a present-day nationality that ends in -ian (like Canadian)")).toEqual({
      text: "Назовите современную национальность, английское название которой оканчивается на «-ian» (например, Canadian)",
      category: "language",
      wordplay: true,
    });
    expect(translateQuestion("Name a nationality ending with the suffix “-an” (for example, South African).")?.text)
      .toBe("Назовите национальность, английское название которой оканчивается на «-an» (например, South African).");
    expect(translateQuestion("Name a present-day nationality that ends in -ian (like Canadian) except American")).toBeNull();
    expect(translateQuestion("Name a nationality that ends in Europe")).toBeNull();
  });
  it("preserves explicit name constraints in known entity categories without treating letters as digits", () => {
    expect(translateQuestion("Name an animal whose name starts with P")).toEqual({
      text: "Назовите животное, название которого начинается на букву «P»",
      category: "animal",
      wordplay: true,
    });
    expect(translateQuestion("Name a country whose name begins with “Ch”!")?.text)
      .toBe("Назовите страну, название которой начинается на «Ch»!");
    expect(translateQuestion("Name a city whose name ends in “burg”")?.text)
      .toBe("Назовите город, название которого оканчивается на «burg»");
    expect(translateQuestion("Name a film whose name contains the letters “th”")?.text)
      .toBe("Назовите фильм, название которого содержит «th»");
    expect(translateQuestion("Name an animal whose name starts with a vowel")).toBeNull();
    expect(translateQuestion("Name an animal whose name starts with vowel")).toBeNull();
    expect(translateQuestion("Name an animal whose name starts with P except extinct ones")).toBeNull();
    expect(translateQuestion("Name an animal whose name starts with “P")).toBeNull();
  });
  it("preserves Latin letter sequences across typographic quotes and wordplay variants", () => {
    for (const token of ['"wr"', "“wr”", "‘wr’", "«wr»", "„wr“", "wr", "`wr`"]) {
      expect(translateQuestion(`Name an English word starting with ${token}`)).toEqual({
        text: "Назовите английское слово, начинающееся на «wr»",
        category: "wordplay",
        wordplay: true,
      });
    }
    expect(translateQuestion("Name an English word that starts with the letters “WR”!")?.text)
      .toBe("Назовите английское слово, начинающееся на «WR»!");
    expect(translateQuestion("Name an English word ending in “-ing”")?.text)
      .toBe("Назовите английское слово, оканчивающееся на «-ing»");
    expect(translateQuestion("Name an English word containing ‘th’")?.text)
      .toBe("Назовите английское слово, содержащее «th»");
    expect(translateQuestion("Name an English word without the letters “wr”")?.text)
      .toBe("Назовите английское слово, не содержащее «wr»");
    expect(translateQuestion("Name an English word starting with “wr” and ending in “y”")).toBeNull();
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
