<div align="center">

<img src="public/icons/icon-128.png" alt="Krillion2RU" width="84" height="84">

# Krillion2RU

**Русская локализация для [krillion.io](https://krillion.io/) — Daily, Unlimited, Archive, Packs и Puffer Party**

[![Extension CI](https://github.com/Basil-AS/krillion2ru/actions/workflows/extension-ci.yml/badge.svg)](https://github.com/Basil-AS/krillion2ru/actions/workflows/extension-ci.yml)
[![Firefox Android Runtime](https://github.com/Basil-AS/krillion2ru/actions/workflows/android-smoke.yml/badge.svg)](https://github.com/Basil-AS/krillion2ru/actions/workflows/android-smoke.yml)
[![Store Preflight](https://github.com/Basil-AS/krillion2ru/actions/workflows/store-preflight.yml/badge.svg)](https://github.com/Basil-AS/krillion2ru/actions/workflows/store-preflight.yml)
[![Release](https://img.shields.io/github/v/release/Basil-AS/krillion2ru?include_prereleases&label=Release&color=0284c7)](https://github.com/Basil-AS/krillion2ru/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-0e7490.svg)](wxt.config.ts)

<br>

[![Скачать с GitHub Releases](https://img.shields.io/badge/GitHub_Releases-Скачать_ZIP-24292f?style=for-the-badge&logo=github&logoColor=white)](https://github.com/Basil-AS/krillion2ru/releases)
[![Chrome Web Store](https://img.shields.io/badge/Chrome_Web_Store-Установить-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/krillion2ru/aebackknglmgkpgeoggfdkkjoemhojnp)
[![Firefox Add-ons](https://img.shields.io/badge/Firefox_AMO_(Desktop_%2B_Android)-Ожидается-FF7139?style=for-the-badge&logo=firefox&logoColor=white)](#статус-публикации-в-магазинах)
<br>
[![Opera Add-ons](https://img.shields.io/badge/Opera-Совместимо_(Chrome_ZIP)-FF1B2D?style=for-the-badge&logo=opera&logoColor=white)](#chrome--chromium--brave--opera--edge)
[![Edge Add-ons](https://img.shields.io/badge/Microsoft_Edge-Совместимо_(Chrome_ZIP)-0078D7?style=for-the-badge&logo=microsoftedge&logoColor=white)](#chrome--chromium--brave--opera--edge)

<p>
  <a href="#скриншоты">Скриншоты</a> ·
  <a href="#статус-публикации-в-магазинах">Магазины</a> ·
  <a href="#возможности">Возможности</a> ·
  <a href="#быстрая-установка">Установка</a> ·
  <a href="#горячие-клавиши">Горячие клавиши</a> ·
  <a href="#архитектура">Архитектура</a> ·
  <a href="#устранение-типовых-проблем">Решение проблем</a>
</p>

</div>

---

> **English summary**: Independent local-first MV3 browser extension for Russian localization of `krillion.io` across Daily, Unlimited, Archive, Themed Packs, and Puffer Party. Features a zero-overlap glassmorphic in-game answer strip, subtle inline English original prompts, Latin letter/suffix preservation (`-ing`, `-ed`, `Q`, `Z`), 4 answer modes (Auto / Translate / Transliteration / Original) with customizable shortcuts, multi-provider translation cascade (Google, MyMemory, Yandex Cloud, DeepL, LibreTranslate, Chrome Native, and offline Mozilla Bergamot WASM v0.6.0), L1/L2 IndexedDB caching, WCAG 2.2 AA Popup/Options in light & dark themes, and completed-round review/export. Zero answer generation, zero gameplay automation, zero telemetry.

---

## Скриншоты

### В игре (`krillion.io` — Daily Dive)

Переведённый HUD (`ГЛУБИНА`, `СЧЁТ`, `ВОПРОС 1 ИЗ 7`), вопрос на русском с мелкой строкой английского оригинала для контекста, кнопка `НЫРНУТЬ` и полупрозрачная панель готового перевода над полем ввода без перекрытия интерфейса:

<p align="center">
  <img src="docs/assets/live-daily.png" alt="Krillion2RU в живом раунде Daily Dive на krillion.io: переведённый HUD, вопрос с мелкой строкой английского оригинала и glassmorphic-панель перевода ответа над полем ввода" width="100%">
</p>

### Компактный Popup (тёмная и светлая темы) и страница настроек

<table>
  <thead>
    <tr>
      <th align="center">Popup · Тёмная тема</th>
      <th align="center">Popup · Светлая тема</th>
      <th align="center">Настройки (Options)</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td align="center" valign="top">
        <img src="docs/assets/popup-dark.png" alt="Компактный Popup Krillion2RU в тёмной теме с pill-переключателями и статус-бейджем Google" width="240">
      </td>
      <td align="center" valign="top">
        <img src="docs/assets/popup-light.png" alt="Компактный Popup Krillion2RU в светлой теме с pill-переключателями и статус-бейджем Google" width="240">
      </td>
      <td align="center" valign="top">
        <img src="docs/assets/options-dark.png" alt="Страница настроек Krillion2RU в тёмной теме с разделами режимов игры, переводчиков и API-ключей" width="420">
      </td>
    </tr>
  </tbody>
</table>

---

## Статус публикации в магазинах

Актуально на 28 декабря 2026 года. Последний предварительный релиз на GitHub — [`v0.9.0-beta.8`](https://github.com/Basil-AS/krillion2ru/releases/tag/v0.9.0-beta.8), версия манифеста `0.9.0.208`. Стабильного релиза `v1.0.0` пока нет.

| Магазин / Платформа | Доступная версия | Статус | Установка |
|---|---|---|---|
| **GitHub Releases** | `0.9.0-beta.8` (28.12.2026) | **Опубликован prerelease** | [Все релизы](https://github.com/Basil-AS/krillion2ru/releases) · [Chrome ZIP](https://github.com/Basil-AS/krillion2ru/releases/download/v0.9.0-beta.8/krillion2ru-0.9.0-beta.8-chrome.zip) · [Firefox ZIP](https://github.com/Basil-AS/krillion2ru/releases/download/v0.9.0-beta.8/krillion2ru-0.9.0-beta.8-firefox.zip) |
| **Chrome Web Store** *(Chrome, Brave, Vivaldi, совместимые Chromium)* | `0.9.0-beta.3` (26.12.2026) | **Опубликовано** — публичная карточка доступна; `beta.8` в магазине пока не подтверждена | [Карточка Krillion2RU в Chrome Web Store](https://chromewebstore.google.com/detail/krillion2ru/aebackknglmgkpgeoggfdkkjoemhojnp) |
| **Firefox Add-ons (AMO)** *(Desktop 140+, Android 142+, Zen)* | — | **Публичная публикация не подтверждена** — в каталоге дополнение пока не найдено | [Поиск в AMO](https://addons.mozilla.org/ru/firefox/search/?q=Krillion2RU) · [Временная установка Firefox Desktop](#firefox-desktop-140--zen-browser) |
| **Opera / Microsoft Edge** | — | Совместимо через Chromium ZIP | [Ручная установка Chromium ZIP](#chrome--chromium--brave--opera--edge) |

### Что нового в последних релизах

- [`v0.9.0-beta.8`](https://github.com/Basil-AS/krillion2ru/releases/tag/v0.9.0-beta.8) — оформлен README со скриншотами живой игры и интерфейса, убраны упоминания неподдерживаемых платформ, устранено последнее CSS-предупреждение Biome (`0` ошибок и `0` предупреждений).
- [`v0.9.0-beta.7`](https://github.com/Basil-AS/krillion2ru/releases/tag/v0.9.0-beta.7) — усиленный контракт публикации CWS v2 / AMO v5 (`19/19` релизных тестов), WCAG 2.2 AA улучшения доступности (`role="status" aria-atomic="true"`, защита бейджей от переполнения, `scroll-padding-block`) и обновлённые закреплённые GitHub Actions v7.
- [`v0.9.0-beta.6`](https://github.com/Basil-AS/krillion2ru/releases/tag/v0.9.0-beta.6) — полная переработка дизайн-системы Popup и Options (pill-переключатели, брендовая шапка, статусные бейджи, двухколоночные сетки), glassmorphic-панель ответа в игре и локализация всех экранов (`/archive`, `/packs`, `/unlimited`, `/party`).
- Полная история изменений — в [CHANGELOG.md](CHANGELOG.md). В GitHub Releases публикуются архивы сборок, исходники, SBOM CycloneDX/SPDX и `SHA256SUMS.txt`.

> Версии в GitHub и магазинах могут различаться: загрузка пакета и проверка API не означают одобрение модерацией. Подробности релизного конвейера — в [docs/CI-CD.md](docs/CI-CD.md).

---

## Возможности

| Модуль | Что делает | Сетевые запросы |
|---|---|---|
| **Навигация и игровой интерфейс** | Обратимый перевод меню (`#site-menu`), интро, HUD, подсказок, поля ввода (`введите ответ…`), кнопки `НЫРНУТЬ`, `/archive`, `/packs` и лобби/комнат `Puffer Party` со стартом после гидратации React (`0` ошибок консоли) | Нет |
| **Вопросы + мелкий оригинал (EN)** | Перевод вопроса уже в фазе `preview` (до появления поля ввода) + приглушённая строка английского оригинала `14px` прямо под вопросом (`RU + EN` / `Только RU` / `Оригинал`) | Только для новых вопросов при включённом онлайн-переводе |
| **Защита латиницы и wordplay** | Алфавитные защитные маркеры `[KRLATIN*]` сохраняют английские буквы, суффиксы (`-ing`, `-ed`, `starting with Q`, `without the letter E`), типографские кавычки, годы и пороги IMDb без искажений | Нет / защитные токены |
| **4 режима ответа и панель без наложения** | Режимы `Авто`, `Перевод`, читаемая ASCII-`Транслитерация`, `Оригинал`. Полупрозрачная панель скрыта до ввода, выравнивается по фактическому ряду контролов (`ResizeObserver`), поддерживает подстановку по клику / `Enter` / `НЫРНУТЬ` и выбор при неоднозначности | Только если слова нет в локальном словаре |
| **Мультипровайдерный каскад и сравнение** | Авто-каскад (**DeepL / Yandex** при наличии ключа → **Google** → **MyMemory** + **LibreTranslate**, **Chrome Native**, **Bergamot WASM**) с карантином сбойных сервисов, автовозвратом, параллельным сравнением до 2 провайдеров и бенчмарком в Options | Только выбранный провайдер (возможна 100% офлайн-работа) |
| **Офлайн Bergamot WASM v0.6.0** | Встроенный движок Mozilla (MPL-2.0) + загрузка моделей `RU↔EN` в один клик с проверкой SHA-256 и локальным импортом в IndexedDB | Только при явном скачивании моделей |
| **Кэш L1 + L2 (IndexedDB)** | Мгновенный кэш вкладки + персистентный L2-кэш (512 записей / 7 дней, LRU) с автоочисткой при обновлении расширения (`runtime.onInstalled`) | Нет |
| **Разбор раундов и экспорт** | Ленивый перевод завершённых раундов (`.ds-done` / `.ds-reveal`) и экспорт в JSON v1 и формуло-безопасный UTF-8 BOM CSV | Нет |
| **Дизайн и доступность (WCAG 2.2 AA)** | Светлая и тёмная темы, компактный Popup (`304px`), `0` горизонтального переполнения при `320px`, сенсорные цели `≥ 44px`, поддержка `prefers-reduced-motion` | Только при нажатии «Проверить» |

---

## Горячие клавиши

Горячие клавиши работают в поле ответа (можно изменить или отключить в **Настройки → Горячие клавиши в поле ответа**):

| Действие | Сочетание по умолчанию |
|---|---|
| Сменить режим ответа (`Авто` → `Перевод` → `Транслит` → `Оригинал`) | `Alt + Shift + T` |
| Вставить готовый перевод без отправки | `Alt + Enter` |
| Предыдущий вариант перевода | `Alt + ArrowUp` |
| Следующий вариант перевода | `Alt + ArrowDown` |
| Показать / скрыть оригинал вопроса | `Alt + Shift + O` |
| Свернуть список вариантов | `Esc` |

---

## Архитектура

```mermaid
flowchart LR
    A["Ввод на krillion.io"] --> B{"Локальный словарь\n+ шаблоны (0 мс)"}
    B -->|Точное совпадение| E["Панель ответа\n+ 1-клик / Enter"]
    B -->|Нет в словаре| C["L1 / L2 IndexedDB кэш"]
    C -->|Попадание| E
    C -->|Промах| D["Background Broker\n(Failover + Карантин)"]
    D --> D1["Онлайн: DeepL / Yandex /\nGoogle / MyMemory / Libre"]
    D --> D2["Локально: Chrome Native /\nBergamot WASM (офлайн)"]
    D1 --> E
    D2 --> E
```

- Весь сетевой код и API-ключи изолированы в фоновом сервис-воркере (`entrypoints/background.ts`) и никогда не попадают на страницу игры.
- Content script не использует сторонних UI-фреймворков (`content.js` gzip ~`36 KiB` при бюджете `≤ 50 KiB`).

---

## Быстрая установка

### Из Chrome Web Store

Откройте [карточку Krillion2RU](https://chromewebstore.google.com/detail/krillion2ru/aebackknglmgkpgeoggfdkkjoemhojnp) в Chrome или совместимом Chromium-браузере и нажмите **«Установить»**. Для самой свежей бета-версии используйте GitHub Releases.

### Из готовых релизов GitHub (ручная установка)

Скачайте нужный архив со страницы [Releases](https://github.com/Basil-AS/krillion2ru/releases) и при желании проверьте контрольную сумму:

```bash
sha256sum -c SHA256SUMS.txt
```

#### Chrome / Chromium / Brave / Opera / Edge

1. Распакуйте `krillion2ru-*-chrome.zip` в постоянную папку.
2. Откройте страницу расширений (`chrome://extensions/`, `opera://extensions/` или `edge://extensions/`).
3. Включите **«Режим разработчика»** (*Developer mode*).
4. Нажмите **«Загрузить распакованное расширение»** и выберите распакованную папку.
5. Откройте или перезагрузите `https://krillion.io/`.

#### Firefox Desktop 140+ / Zen Browser

1. Откройте `about:debugging#/runtime/this-firefox`.
2. Нажмите **«Загрузить временное дополнение»** и выберите `krillion2ru-*-firefox.zip` (или `manifest.json` из распакованной папки).
3. Постоянная установка станет доступна после одобрения и подписания пакета в AMO.

#### Firefox Android 142+

1. Для локальной отладки через `adb`: `pnpm run dev:android` или `web-ext run --target=firefox-android`.
2. Для обычной установки нужен подписанный пакет AMO (публичная публикация ожидается).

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

## Настройка переводчиков и офлайн-режима

- **По умолчанию (без ключей)**: работает каскад **«Авто»** — сначала локальный словарь и шаблоны, затем Google Translate, резервом MyMemory.
- **Свои API-ключи (Yandex Cloud / DeepL / LibreTranslate)**: выберите переводчик в Popup или Options — поля для ключа появятся прямо под списком. Ключи хранятся только локально в `browser.storage.local`.
- **100% офлайн (Bergamot WASM)**: выберите **«Bergamot WASM (офлайн)»** и нажмите **«Скачать офлайн-модели (RU↔EN)»** прямо в Popup (проверка SHA-256, хранение в IndexedDB) либо импортируйте файлы вручную в Options.
- **Проверка статуса**: кнопка **«Проверить»** в Popup проверяет ключи/модели и выполняет короткий тестовый перевод с замером отклика.

---

## Приватность и честная игра

- **Минимальные разрешения**: `storage` и `https://krillion.io/*`, а для работы онлайн-перевода из коробки — `https://translate.googleapis.com/*` и `https://api.mymemory.translated.net/*`. Хосты Yandex Cloud, DeepL, LibreTranslate и моделей Mozilla Bergamot вынесены в `optional_host_permissions` и запрашиваются только по клику.
- **Никаких читов и автоматизации**: расширение не генерирует ответы, не подсказывает редкие варианты, не читает скрытые данные, не меняет таймер и не отправляет ответы без действия пользователя.
- **Обезличенная диагностика**: локальный журнал хранит не более 50 категориальных событий без черновиков, вопросов, ключей и персональных данных.
- Подробнее: [docs/PRIVACY.md](docs/PRIVACY.md), [SECURITY.md](SECURITY.md), [NOTICE.md](NOTICE.md).

---

## Устранение типовых проблем

| Проблема | Причина и решение |
|---|---|
| После обновления расширения ничего не изменилось | Замените файлы в распакованной папке, нажмите **«Обновить»** на `chrome://extensions/` и перезагрузите вкладку `krillion.io` (L2-кэш очищается автоматически при обновлении). |
| Не видно мелкой строки оригинала под вопросом | Откройте Popup и выберите **«Вопросы → RU + EN»** (или сбросьте настройки в Options). |
| Переводчик не отвечает или перешёл в «Паузу» | Нажмите **«Проверить»** в Popup — бейдж покажет точную причину (лимит, нет ключа, не скачаны офлайн-модели). При лимитах Google/MyMemory укажите бесплатный ключ DeepL/Yandex или переключитесь на офлайн **Bergamot WASM**. |
| Ошибка SHA-256 при импорте модели Bergamot | Проверьте, что выбраны файлы архитектуры `base-memory` из закреплённой ревизии Mozilla (`src/translation/bergamot-registry.ts`) для нужной пары (`ru-en` / `en-ru`). |
| Расширение не активируется на `/faq` или `/account` | Игровые адаптеры намеренно не монтируются на неигровых страницах (локализуется только навигация). |

---

## Документация и лицензия

- [PROJECT.md](PROJECT.md) · [ARCHITECTURE.md](ARCHITECTURE.md) · [DESIGN.md](DESIGN.md) · [ROADMAP.md](ROADMAP.md) · [CHANGELOG.md](CHANGELOG.md)
- [docs/PERFORMANCE.md](docs/PERFORMANCE.md) · [docs/TESTING.md](docs/TESTING.md) · [docs/CI-CD.md](docs/CI-CD.md) · [docs/INTEGRATION-RESEARCH.md](docs/INTEGRATION-RESEARCH.md) · [CONTRIBUTING.md](CONTRIBUTING.md)

Исходный код Krillion2RU распространяется под лицензией [MIT](LICENSE). Сторонние компоненты (включая Mozilla Bergamot v0.6.0 под MPL-2.0) перечислены в [NOTICE.md](NOTICE.md).
