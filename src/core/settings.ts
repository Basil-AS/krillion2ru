export const SETTINGS_KEY = "krillion2ru.settings.v1";

export type Settings = Readonly<{
  schemaVersion: 1;
  enabled: boolean;
}>;

export const DEFAULT_SETTINGS: Settings = Object.freeze({
  schemaVersion: 1,
  enabled: true,
});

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
  return { schemaVersion: 1, enabled: value.enabled };
}
