export const SETTINGS_KEY = "krillion2ru.settings.v1";

export type Settings = Readonly<{
  schemaVersion: 1;
  enabled: boolean;
  experimentalDaily: boolean;
  remoteMyMemory: boolean;
  exactNativeHandoff: boolean;
}>;

export const DEFAULT_SETTINGS: Settings = Object.freeze({
  schemaVersion: 1,
  enabled: true,
  experimentalDaily: false,
  remoteMyMemory: false,
  exactNativeHandoff: false,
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
  return {
    schemaVersion: 1,
    enabled: value.enabled,
    experimentalDaily: "experimentalDaily" in value && value.experimentalDaily === true,
    remoteMyMemory: "remoteMyMemory" in value && value.remoteMyMemory === true,
    exactNativeHandoff: "exactNativeHandoff" in value && value.exactNativeHandoff === true,
  };
}
