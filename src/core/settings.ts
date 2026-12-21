export const SETTINGS_KEY = "krillion2ru.settings.v1";

export type DisplayMode = "ru" | "bilingual" | "original";

export type Settings = Readonly<{
  schemaVersion: 1;
  enabled: boolean;
  displayMode: DisplayMode;
  experimentalDaily: boolean;
  partyEnabled: boolean;
  reviewEnabled: boolean;
  bergamotEnabled: boolean;
  remoteMyMemory: boolean;
  exactNativeHandoff: boolean;
}>;

export const DEFAULT_SETTINGS: Settings = Object.freeze({
  schemaVersion: 1,
  enabled: true,
  displayMode: "ru",
  experimentalDaily: false,
  partyEnabled: false,
  reviewEnabled: true,
  bergamotEnabled: false,
  remoteMyMemory: false,
  exactNativeHandoff: false,
});

function readDisplayMode(value: unknown): DisplayMode {
  return value === "bilingual" || value === "original" || value === "ru" ? value : "ru";
}

export function readSettings(value: unknown): Settings {
  if (
    typeof value !== "object" ||
    value === null ||
    !("schemaVersion" in value) ||
    value.schemaVersion !== 1 ||
    !("enabled" in value) ||
    typeof value.enabled !== "boolean"
  ) {
    return DEFAULT_SETTINGS;
  }
  const record = value as Record<string, unknown>;
  return {
    schemaVersion: 1,
    enabled: value.enabled,
    displayMode: readDisplayMode(record.displayMode),
    experimentalDaily: record.experimentalDaily === true,
    partyEnabled: record.partyEnabled === true,
    reviewEnabled: record.reviewEnabled !== false,
    bergamotEnabled: record.bergamotEnabled === true,
    remoteMyMemory: record.remoteMyMemory === true,
    exactNativeHandoff: record.exactNativeHandoff === true,
  };
}
