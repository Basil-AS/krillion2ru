import { ANSWER_MODES, DEFAULT_HOTKEYS, readCompareProviders, readHotkeys, type AnswerMode, type Hotkeys, type OnlineProvider, type ProviderStrategy, type SelectionPolicy } from "./answer-workflow";

export const SETTINGS_KEY = "krillion2ru.settings.v1";

export type DisplayMode = "ru" | "bilingual" | "original";

export type TranslationProviderId =
  | "auto"
  | "google"
  | "mymemory"
  | "yandex"
  | "deepl"
  | "libretranslate"
  | "bergamot"
  | "native";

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
  autoTranslateOnline: boolean;
  provider: TranslationProviderId;
  answerMode: AnswerMode;
  providerStrategy: ProviderStrategy;
  selectionPolicy: SelectionPolicy;
  compareProviders: readonly OnlineProvider[];
  hotkeysEnabled: boolean;
  hotkeys: Hotkeys;
  shareQuestionContext: boolean;
  yandexApiKey: string;
  yandexFolderId: string;
  deeplApiKey: string;
  libreUrl: string;
  libreApiKey: string;
}>;

export const DEFAULT_LIBRE_URL = "https://libretranslate.com/translate";

export const DEFAULT_SETTINGS: Settings = Object.freeze({
  schemaVersion: 1,
  enabled: true,
  displayMode: "bilingual",
  experimentalDaily: true,
  partyEnabled: true,
  reviewEnabled: true,
  bergamotEnabled: false,
  remoteMyMemory: false,
  exactNativeHandoff: true,
  autoTranslateOnline: true,
  provider: "auto",
  answerMode: "auto",
  providerStrategy: "fallback",
  selectionPolicy: "auto",
  compareProviders: [],
  hotkeysEnabled: true,
  hotkeys: { ...DEFAULT_HOTKEYS },
  shareQuestionContext: false,
  yandexApiKey: "",
  yandexFolderId: "",
  deeplApiKey: "",
  libreUrl: DEFAULT_LIBRE_URL,
  libreApiKey: "",
});

const VALID_PROVIDERS = new Set<TranslationProviderId>([
  "auto",
  "google",
  "mymemory",
  "yandex",
  "deepl",
  "libretranslate",
  "bergamot",
  "native",
]);

function readDisplayMode(value: unknown): DisplayMode {
  return value === "bilingual" || value === "original" || value === "ru" ? value : DEFAULT_SETTINGS.displayMode;
}

function readProvider(value: unknown): TranslationProviderId {
  return typeof value === "string" && VALID_PROVIDERS.has(value as TranslationProviderId)
    ? (value as TranslationProviderId)
    : "auto";
}

function readShortString(value: unknown, fallback = "", max = 256): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  return trimmed.length <= max ? trimmed : trimmed.slice(0, max);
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
    experimentalDaily: typeof record.experimentalDaily === "boolean" ? record.experimentalDaily : DEFAULT_SETTINGS.experimentalDaily,
    partyEnabled: typeof record.partyEnabled === "boolean" ? record.partyEnabled : DEFAULT_SETTINGS.partyEnabled,
    reviewEnabled: typeof record.reviewEnabled === "boolean" ? record.reviewEnabled : DEFAULT_SETTINGS.reviewEnabled,
    bergamotEnabled: record.bergamotEnabled === true,
    remoteMyMemory: record.remoteMyMemory === true,
    exactNativeHandoff: typeof record.exactNativeHandoff === "boolean" ? record.exactNativeHandoff : DEFAULT_SETTINGS.exactNativeHandoff,
    autoTranslateOnline: typeof record.autoTranslateOnline === "boolean" ? record.autoTranslateOnline : DEFAULT_SETTINGS.autoTranslateOnline,
    provider: readProvider(record.provider),
    answerMode: ANSWER_MODES.includes(record.answerMode as AnswerMode) ? record.answerMode as AnswerMode : "auto",
    providerStrategy: record.providerStrategy === "compare" ? "compare" : "fallback",
    selectionPolicy: record.selectionPolicy === "manual" ? "manual" : "auto",
    compareProviders: readCompareProviders(record.compareProviders),
    hotkeysEnabled: record.hotkeysEnabled !== false,
    hotkeys: readHotkeys(record.hotkeys),
    shareQuestionContext: record.shareQuestionContext === true,
    yandexApiKey: readShortString(record.yandexApiKey),
    yandexFolderId: readShortString(record.yandexFolderId, "", 128),
    deeplApiKey: readShortString(record.deeplApiKey),
    libreUrl: readShortString(record.libreUrl, DEFAULT_LIBRE_URL, 256) || DEFAULT_LIBRE_URL,
    libreApiKey: readShortString(record.libreApiKey),
  };
}
