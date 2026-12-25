# Krillion2RU

[![Extension CI](https://github.com/Basil-AS/krillion2ru/actions/workflows/extension-ci.yml/badge.svg)](https://github.com/Basil-AS/krillion2ru/actions/workflows/extension-ci.yml)
[![Firefox Android Runtime](https://github.com/Basil-AS/krillion2ru/actions/workflows/android-runtime.yml/badge.svg)](https://github.com/Basil-AS/krillion2ru/actions/workflows/android-runtime.yml)
[![Release](https://img.shields.io/github/v/release/Basil-AS/krillion2ru?include_prereleases)](https://github.com/Basil-AS/krillion2ru/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-0e7490.svg)](wxt.config.ts)

Независимое локальное MV3-расширение русской локализации для [`https://krillion.io/`](https://krillion.io/) с поддержкой **Chrome Desktop**, **Firefox Desktop (140+)**, **Firefox Android (142+)** и **Zen Browser**.

> **English summary**: Independent, local-first MV3 browser extension for Russian localization of `krillion.io`. Features a deterministic question template catalog, a CC0/Wikidata factual entity index (220+ entries) with explicit ambiguity resolution, an optional offline Mozilla Bergamot v0.6.0 (WASM, MPL-2.0) translation engine, multi-mode support (Daily, Unlimited, Archive, Packs, read-only Puffer Party), completed-round review & JSON/CSV export, and strict privacy isolation. Zero answer generation, zero gameplay automation, zero telemetry.

---

## Возможности

| Модуль | Описание | Сетевые запросы |
|---|---|---|
| **Навигация и хром** | Обратимая локализация меню (`#site-menu`), интро, HUD, подсказок и кнопок `krillion.io` с безопасным стартом после гидратации React | Нет |
| **Вопросы и ограничения** | 115+ локальных шаблонов (перевод уже на этапе `preview`) + онлайн/офлайн перевод неизвестных вопросов с сохранением чисел, годов и wordplay | Только для неизвестных вопросов при включённом онлайн-переводе |
| **Индекс сущностей (CC0)** | 220+ фактологических записей (фильмы, книги, страны, игры, музыка, наука) с кнопками выбора при неоднозначности | Нет |
| **Режимы отображения** | `Русский` (оригинал по кнопке), `Двуязычный (RU + EN)`, `Только оригинал (EN)` | Нет |
| **Подстановка в одно действие** | Подстановка готового однозначного перевода ответа по штатному `Dive` / `Enter` или клику по плашке предпросмотра | Нет |
| **Мультипровайдерный перевод** | Каскад: **Google Translate** (без ключа), **MyMemory** (без ключа), **Яндекс Облако** (API-ключ), **DeepL** Free/Pro (API-ключ), **LibreTranslate / свой URL**, **Chrome Native** и **офлайн Bergamot WASM** | Только выбранный провайдер (можно переключить на 100% офлайн) |
| **Офлайн-перевод Bergamot** | Встроенный движок Mozilla Bergamot v0.6.0 (WASM, MPL-2.0) + загружаемые по клику модели `ru-en` / `en-ru` с проверкой SHA-256 и локальным импортом | Только при явном скачивании весов модели |
| **Кэш L1 + L2 (IndexedDB)** | Синхронный L1-кэш вкладки + персистентный L2-кэш в IndexedDB расширения (512 записей / 7 дней, LRU) | Нет |
| **Все режимы Krillion** | `Daily`, `Unlimited`, `Archive`, `Packs` и `Puffer Party` (лобби + активные раунды; имена игроков, чат и поля комнаты не затрагиваются) | Только текст вопроса/черновика ответа (без имён и чата) |
| **Разбор и экспорт** | Ленивый перевод завершённых раундов (`.ds-done` / `.ds-reveal`) и экспорт в JSON v1 и UTF-8 BOM CSV (защита от формул) | Нет |
| **Доступность (WCAG 2.2 AA)** | Светлая/тёмная темы, `prefers-contrast: more`, `prefers-reduced-motion`, touch-цели `≥ 44px`, ширина `320px` без переполнения | Нет |

---

## Поддерживаемые браузеры и статус проверки

| Платформа | Сборка | Автоматическая проверка | Статус |
|---|---|---|---|
| **Chrome / Chromium Desktop** | `*-chrome.zip` (MV3) | Playwright E2E (8 спецификаций), проверка на живом `krillion.io`, манифест и бюджеты | Проверено в CI и на живом сайте |
| **Firefox Desktop 140+** | `*-firefox.zip` (MV3) | `web-ext lint` (0/0/0), Gecko 140.0 + актуальный Firefox в CI | Проверено в CI |
| **Firefox Android 142+** | `*-firefox.zip` (MV3) | Эмулятор API 35 с установленными APK 142.0 и 161.0 в CI | Проверено в эмуляторе CI; тест на физическом ARM64-телефоне требуется до `1.0.0` |
| **Zen Browser** | `*-firefox.zip` (MV3) | Совместимый Gecko MV3 пакет | Требует ручной проверки до `1.0.0` |

---

## Быстрая установка

### Из готовых релизов GitHub (рекомендуется)

Скачайте архив нужного браузера со страницы [Releases](https://github.com/Basil-AS/krillion2ru/releases) и проверьте контрольную сумму:

```bash
sha256sum -c SHA256SUMS.txt
```

- **Chrome / Chromium (Linux / Windows / macOS)**:
  1. Распакуйте `krillion2ru-*-chrome.zip`.
  2. Откройте `chrome://extensions/`, включите «Режим разработчика» (Developer mode).
  3. Нажмите «Загрузить распакованное расширение» и выберите распакованную папку.
- **Firefox Desktop 140+ / Zen Browser**:
  1. Откройте `about:debugging#/runtime/this-firefox`.
  2. Нажмите «Загрузить временное дополнение» и выберите `krillion2ru-*-firefox.zip` (или `manifest.json` из распакованной папки).
- **Firefox Android 142+**:
  1. Для локальной отладки через `adb`: `pnpm run dev:android` или `web-ext run --target=firefox-android`.
  2. Установка подписанного дополнения из AMO станет доступна после первичной публикации листинга мейнтейнером.

### Сборка из исходников (Linux / Windows / macOS)

Требуются Node.js 24+ и `pnpm@10.34.10`:

```bash
git clone https://github.com/Basil-AS/krillion2ru.git
cd krillion2ru
pnpm install --frozen-lockfile
pnpm run zip:chrome
pnpm run zip:firefox
```

Готовые архивы появятся в `.output/`.

---

## Настройка офлайн-движка Bergamot (WASM)

1. Откройте страницу настроек расширения (**Popup → Переводчики, Bergamot и настройки**).
2. Включите **«Включить локальный офлайн-перевод Bergamot»**.
3. Нажмите **«Скачать RU → EN»** (~35 МБ) и/или **«Скачать EN → RU»** (~34 МБ) и подтвердите опциональное разрешение для хоста моделей Mozilla (`storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data`).
4. Все три файла пары (`.bin`, `.s2t.bin`, `.spm`) распаковываются локально через `DecompressionStream("gzip")`, проверяются по закреплённым SHA-256 и сохраняются в IndexedDB расширения.
5. Для полностью изолированной среды доступен **локальный импорт файлов** (раскрывающийся блок «Импорт локальных файлов модели»).

---

## Приватность и честная игра

- **Минимальные разрешения**: `storage` и хост-доступ только к `https://krillion.io/*`. Все сетевые источники (веса моделей Mozilla и опциональный MyMemory) находятся в `optional_host_permissions` и никогда не активируются без явного клика пользователя.
- **Никаких читов и автоматизации**: расширение не генерирует ответы, не подсказывает редкие варианты, не читает скрытые данные, не изменяет таймер и не отправляет ответы без действия пользователя.
- **Обезличенная диагностика**: локальный журнал хранит не более 50 категориальных событий без черновиков, вопросов, URL с параметрами и токенов.
- Подробности: [docs/PRIVACY.md](docs/PRIVACY.md), [SECURITY.md](SECURITY.md), [NOTICE.md](NOTICE.md).

---

## Устранение типовых проблем

| Проблема | Причина и решение |
|---|---|
| Вопрос остался на английском | Вопрос содержит нестандартное ограничение (например, подсчёт букв/wordplay) или отсутствует в каталоге шаблонов — это намеренная защита от искажения правил. Включите Bergamot `EN → RU` или Chrome Native Translator для машинного предпросмотра. |
| Ответ не подставляется по `Dive` / `Enter` | Подстановка в одно действие работает только для однозначных словарных совпадений при включённой опции в настройках. Для неоднозначных названий выберите нужный год кнопкой `Выбрать: ...`. |
| Ошибка SHA-256 при импорте модели Bergamot | Убедитесь, что выбраны файлы архитектуры `base-memory` из закреплённой ревизии Mozilla (`src/translation/bergamot-registry.ts`), соответствующие выбранной паре (`ru-en` или `en-ru`). |
| Расширение не активируется на `/faq` или `/account` | Адаптеры игровых режимов намеренно не монтируются на неигровых страницах (локализуется только навигация). |

---

## Документация проекта

- [PROJECT.md](PROJECT.md) — цели, границы и нефункциональные требования
- [ARCHITECTURE.md](ARCHITECTURE.md) — архитектура модулей и контракты
- [DESIGN.md](DESIGN.md) — дизайн-система и доступность
- [ROADMAP.md](ROADMAP.md) — дорожная карта релизов
- [CHANGELOG.md](CHANGELOG.md) — история изменений
- [docs/PERFORMANCE.md](docs/PERFORMANCE.md) — бюджеты производительности и Firefox Android
- [docs/TESTING.md](docs/TESTING.md) — стратегия тестирования и фикстуры
- [docs/CI-CD.md](docs/CI-CD.md) — GitFlow, CI/CD и публикация релизов
- [docs/INTEGRATION-RESEARCH.md](docs/INTEGRATION-RESEARCH.md) — реестр контрактов DOM и маршрутов
- [docs/REFERENCE-PROJECTS.md](docs/REFERENCE-PROJECTS.md) — обзор референсных проектов и лицензий
- [CONTRIBUTING.md](CONTRIBUTING.md) — правила разработки и PR

## Лицензия

Исходный код Krillion2RU распространяется под лицензией [MIT](LICENSE). Сторонние компоненты (включая Mozilla Bergamot v0.6.0 под MPL-2.0) перечислены в [NOTICE.md](NOTICE.md).
