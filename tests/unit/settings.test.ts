import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, readSettings } from "../../src/core/settings";

describe("settings", () => {
  it("uses safe defaults for missing and invalid records", () => {
    for (const value of [undefined, null, false, 1, {}, { enabled: false }, { schemaVersion: 2, enabled: false }, { schemaVersion: 1, enabled: "false" }]) {
      expect(readSettings(value)).toEqual(DEFAULT_SETTINGS);
    }
  });
  it("preserves an explicit disabled state", () => {
    expect(readSettings({ schemaVersion: 1, enabled: false })).toEqual({
      ...DEFAULT_SETTINGS,
      enabled: false,
    });
  });
  it("validates displayMode and falls back safely", () => {
    expect(readSettings({ schemaVersion: 1, enabled: true, displayMode: "bilingual" }).displayMode).toBe("bilingual");
    expect(readSettings({ schemaVersion: 1, enabled: true, displayMode: "original" }).displayMode).toBe("original");
    expect(readSettings({ schemaVersion: 1, enabled: true, displayMode: "invalid" }).displayMode).toBe("ru");
  });
  it("requires explicit opt-in for the experimental adapter", () => {
    expect(readSettings({ schemaVersion: 1, enabled: true, experimentalDaily: true }).experimentalDaily).toBe(true);
    expect(readSettings({ schemaVersion: 1, enabled: true, experimentalDaily: "true" }).experimentalDaily).toBe(false);
  });
  it("requires explicit consent for the remote provider", () => {
    expect(readSettings({ schemaVersion: 1, enabled: true, experimentalDaily: true }).remoteMyMemory).toBe(false);
    expect(readSettings({ schemaVersion: 1, enabled: true, experimentalDaily: true, remoteMyMemory: true }).remoteMyMemory).toBe(true);
    expect(readSettings({ schemaVersion: 1, enabled: true, remoteMyMemory: "true" }).remoteMyMemory).toBe(false);
  });
  it("requires explicit opt-in for the native handoff", () => {
    expect(readSettings({ schemaVersion: 1, enabled: true }).exactNativeHandoff).toBe(false);
    expect(readSettings({ schemaVersion: 1, enabled: true, exactNativeHandoff: true }).exactNativeHandoff).toBe(true);
    expect(readSettings({ schemaVersion: 1, enabled: true, exactNativeHandoff: "true" }).exactNativeHandoff).toBe(false);
  });
  it("drops unknown fields", () => {
    expect(readSettings({ schemaVersion: 1, enabled: true, unknown: "ignored" })).toEqual(DEFAULT_SETTINGS);
  });
});
