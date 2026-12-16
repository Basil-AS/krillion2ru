import { describe, expect, it } from "vitest";
import { translateNavigationLabel } from "../../src/i18n/navigation";

describe("exact navigation catalog", () => {
  it("localizes known navigation", () => {
    expect(translateNavigationLabel("Daily Dive")).toBe("Ежедневная игра");
    expect(translateNavigationLabel("Settings")).toBe("Настройки");
    expect(translateNavigationLabel("Archive")).toBe("Архив");
  });
  it("preserves surrounding whitespace", () => {
    expect(translateNavigationLabel("  Settings\n")).toBe("  Настройки\n");
  });
  it("does not translate arbitrary questions, answers or prototype keys", () => {
    for (const value of ["Name a movie", "Daily Dive answers", "settings", "constructor", "__proto__", "", "Храбрая сердцем"]) {
      expect(translateNavigationLabel(value)).toBe(value);
    }
  });
  it("is idempotent", () => {
    const translated = translateNavigationLabel("Friends");
    expect(translateNavigationLabel(translated)).toBe(translated);
  });
});
