# Third-Party Notices and Data Provenance

Krillion2RU original source code is licensed under the MIT License (see [LICENSE](LICENSE)).
The packaged extension and optional offline assets include or reference the following third-party components:

## 1. Mozilla Bergamot Translator WASM Engine (MPL-2.0)

- **Files**: `public/bergamot/bergamot-translator.wasm`, `public/bergamot/bergamot-translator.js`, `public/bergamot/bergamot-translator.mjs`, `public/bergamot/LICENSE`, `vendor/bergamot/LICENSE`, `vendor/bergamot/engine.lock.json`
- **License**: Mozilla Public License 2.0 (MPL-2.0)
- **Provenance**:
  - WASM binary: Mozilla Remote Settings collection `translations-wasm-v2` v4.0, release `v0.6.0`, record `ce71828c-5e7a-4024-8f18-03064bf0b9f0` (`SHA-256: f38ef807636a7c994afedaab7ff8ffe0d590d21897f05139f747b80fd7bbe926`).
  - Emscripten glue: Mozilla Firefox tree revision `48d55cf7ec80093903e2ef7f58b61a84a22ef716`, `toolkit/components/translations/bergamot-translator/bergamot-translator.js` (`SHA-256: faff1ef6285b0d26f01787776fd49299dfb756ecb9688aa990c250e66797b47d`).
- **Notice**: The MPL-2.0 license text is distributed alongside the engine binaries in `public/bergamot/LICENSE` and `vendor/bergamot/LICENSE`.

## 2. Mozilla Translations RU↔EN Neural Models (Optional, Opt-in Download Only)

- **Source**: Official Mozilla Translations Google Cloud Storage bucket (`https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/`), `base-memory` models pinned by SHA-256 in `src/translation/bergamot-registry.ts`.
- **Distribution**: Not bundled in the extension archive. Downloaded only upon explicit user consent and optional host permission grant (or imported locally from user files) and verified by SHA-256 before storage in extension-owned IndexedDB.
- **License**: Subject to upstream Mozilla Translations model registry licensing (CC-BY-SA-4.0 / MPL-2.0 as published by `mozilla/translations`).

## 3. Local Factual Entity Index (CC0 1.0)

- **File**: `src/entities/local.ts`
- **Provenance**: Independently curated factual titles, release years, and Russian/English aliases derived from CC0 1.0 public structured knowledge (Wikidata labels/aliases).
- **Boundary**: Contains no proprietary Krillion answer banks, frequency tables, rarity scores, or scraped gameplay data.
