import { describe, expect, it } from "vitest";
import { DEFAULT_LIBRE_URL, DEFAULT_SETTINGS, readSettings } from "../../src/core/settings";

describe("settings validation", () => {
  it("falls back to working out-of-the-box defaults for invalid storage payloads", () => {
    for (const value of [undefined, null, {}, { schemaVersion: 2, enabled: false }, { schemaVersion: 1, enabled: "yes" }]) {
      expect(readSettings(value)).toEqual(DEFAULT_SETTINGS);
    }
    expect(DEFAULT_SETTINGS.enabled).toBe(true);
    expect(DEFAULT_SETTINGS.experimentalDaily).toBe(true);
    expect(DEFAULT_SETTINGS.partyEnabled).toBe(true);
    expect(DEFAULT_SETTINGS.exactNativeHandoff).toBe(true);
    expect(DEFAULT_SETTINGS.autoTranslateOnline).toBe(true);
    expect(DEFAULT_SETTINGS.provider).toBe("auto");
  });

  it("reads valid settings and ignores unknown keys", () => {
    expect(readSettings({ schemaVersion: 1, enabled: false })).toEqual({
      ...DEFAULT_SETTINGS,
      enabled: false,
    });
    expect(
      readSettings({
        schemaVersion: 1,
        enabled: true,
        experimentalDaily: false,
        partyEnabled: false,
        exactNativeHandoff: false,
        autoTranslateOnline: false,
        provider: "yandex",
        yandexApiKey: "test-key",
        deeplApiKey: "deepl-key:fx",
        libreUrl: "http://localhost:5000/translate",
        unknown: "ignored",
      }),
    ).toEqual({
      ...DEFAULT_SETTINGS,
      experimentalDaily: false,
      partyEnabled: false,
      exactNativeHandoff: false,
      autoTranslateOnline: false,
      provider: "yandex",
      yandexApiKey: "test-key",
      deeplApiKey: "deepl-key:fx",
      libreUrl: "http://localhost:5000/translate",
    });
  });

  it("validates displayMode and provider strictly", () => {
    expect(readSettings({ schemaVersion: 1, enabled: true, displayMode: "bilingual" }).displayMode).toBe("bilingual");
    expect(readSettings({ schemaVersion: 1, enabled: true, displayMode: "invalid" }).displayMode).toBe("ru");
    expect(readSettings({ schemaVersion: 1, enabled: true, provider: "deepl" }).provider).toBe("deepl");
    expect(readSettings({ schemaVersion: 1, enabled: true, provider: "unknown" }).provider).toBe("auto");
    expect(readSettings({ schemaVersion: 1, enabled: true, libreUrl: "" }).libreUrl).toBe(DEFAULT_LIBRE_URL);
  });
});
