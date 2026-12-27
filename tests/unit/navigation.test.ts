import { describe, expect, it } from "vitest";
import { translateMenuLabel, translateNavigationLabel } from "../../src/i18n/navigation";

describe("exact navigation catalog", () => {
  it("localizes known navigation", () => {
    expect(translateNavigationLabel("Daily Dive")).toBe("Ежедневная игра");
    expect(translateNavigationLabel("THE DAILY DIVE")).toBe("ЕЖЕДНЕВНЫЙ ЗАПЛЫВ");
    expect(translateNavigationLabel("TODAY'S DIVE")).toBe("ЕЖЕДНЕВНЫЙ ЗАПЛЫВ");
    expect(translateNavigationLabel("the ocean continues")).toBe("океан продолжается");
    expect(translateNavigationLabel("themed packs · beyond the daily dive")).toBe(
      "тематические наборы · за пределами ежедневного заплыва",
    );
    expect(translateNavigationLabel("7 prompts · 25 seconds each · rarer answers sink deeper")).toBe(
      "7 вопросов · по 25 секунд · редкие ответы погружаются глубже",
    );
    expect(translateNavigationLabel("Settings")).toBe("Настройки");
    expect(translateNavigationLabel("Archive")).toBe("Архив");
  });
  it("localizes exact uppercase menu labels and separate card descriptions only in menu scope", () => {
    expect(translateMenuLabel("THEMED PACKS")).toBe("Тематические наборы");
    expect(translateMenuLabel("MERCH")).toBe("Мерч");
    expect(translateMenuLabel("Tees, sweats & caps")).toBe("Футболки, свитшоты и кепки");
    expect(translateMenuLabel("TRY CHAINLE")).toBe("Попробовать Chainle");
    expect(translateMenuLabel("settings")).toBe("Настройки");
    expect(translateNavigationLabel("settings")).toBe("settings");
    expect(translateMenuLabel("Unrelated content")).toBe("Unrelated content");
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
