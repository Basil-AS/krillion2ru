# Product specification — Krillion2RU

Status: proposed baseline. Implementation and measurements are tracked separately in issues and pull requests.

## 1. Product and non-goals

A Russian language companion for https://krillion.io/ that feels like the original UI. It preserves the player's intent, original question constraints, official correction, timer, score, and session. The user must remain in control of their own input and submissions. No answer generator, rare-answer hints, automatic queueing, ranked-game automation, undisclosed traffic or score manipulation, paywall/access-control bypass, or retrieval of non-revealed answers. No dependency on a proprietary server for basic localization.

Primary languages: ru and en. The game still receives the equivalent original-language answer, not a generated answer to the question. Support the separate PlayDaily platform only with its own adapter and validated contracts. No assumption of identical APIs or features.

## 2. Functional requirements

| ID | Requirement | Priority |
|---|---|---|
| F01 | Enable/disable per platform, immediate restore to original page without reload where safe | P0 |
| F02 | Localize stable navigation, menus, button labels, accessibility labels and known UI messages using bundled locale catalogs | P0 |
| F03 | Translate dynamic questions while retaining all restrictions, qualifiers, original text and English wordplay | P0 |
| F04 | Preserve editable Russian draft; offer equivalent English wording and alternative entity matches with confidence and source | P0 |
| F05 | User explicitly confirms the intended translation before the site's normal submission; preserve IME, focus, keyboard, touch and input history | P0 |
| F06 | Distinguish accepted/rejected/correction/timeout; localize the official response without silently accepting an unrelated correction | P0 |
| F07 | Cancellation and round-aware state; never overwrite a newer draft, submit an old answer, or extend the game timer | P0 |
| F08 | Local-first translation, provider health, failover, time budget, offline fallback, visible provider status and no mandatory account | P0 |
| F09 | Context-aware entity resolution for films, books, music, games, geography, languages, animals and names; use licensed sources and distinguish ambiguous IDs | P1 |
| F10 | Daily Dive, Unlimited, archive, thematic packs, results and settings; support each route only after independent verification | P1 |
| F11 | Puffer Party: translate current prompt and authorized visible game messages, preserve turn and connection state; do not generate or submit answers automatically | P1 |
| F12 | Results: translate visible review entries on demand, show original and localized title, preserve official tiers and scores | P1 |
| F13 | User-triggered export of completed, normally revealed results in versioned JSON/CSV; local data and completeness/provenance report | P1 |
| F14 | Compact settings: provider, original/translated display, shortcut preferences, cache, storage and privacy controls | P1 |
| F15 | Local diagnostic export with redaction, no automatic telemetry; reset and purge | P1 |
| F16 | Browser badge and popup reflect state; browser-native commands where appropriate | P2 |
| F17 | Optional PlayDaily adapter, Firefox Android and Edge after acceptance testing | P2 |

## 3. Translation quality

- UI catalog is deterministic and offline, reviewed by Russian speakers.
- Resolve named entities before generic MT. Use official localized titles when verifiable; for example, Russian release title of Brave (2012) maps to Brave, not Braveheart.
- Preserve title punctuation, dates, numbers, case where meaningful, acronym and language constraints. A question about English words, suffixes or letters must remain an English-language task; never silently convert its predicate to Russian.
- Do not confuse an alias with a different entity. Multiple matches require explicit choice; low confidence shows original input and alternatives. Never translate proper names by guessing when identity is ambiguous.
- Cloud providers translate/rewrite only the user's supplied text and relevant question context. They are not asked to invent answers. No hidden game answer bank used in active rounds.
- Review display can translate selected/visible text lazily, never thousands of entries at once.

## 4. UX and compatibility

Use native DOM and site layout for existing elements. Keep native controls and official timing/scoring. Add a single inline translation status/preview, not a persistent oversized overlay. Support original/translated/bilingual view, keyboard and accessibility. Do not remove legal notices, native controls, sign-in or paid features. Restore DOM changes safely on navigation, disable and unload.

Desktop Firefox (current stable + ESR where supported), Zen compatibility smoke tests, Chrome stable; Edge and Android validation are separate. Browser support is published only after running the relevant acceptance suite.

## 5. Acceptance

A release must pass the matrix in [docs/TESTING.md](docs/TESTING.md), all CI gates in [docs/CI-CD.md](docs/CI-CD.md) and a review of data flows in [docs/PRIVACY.md](docs/PRIVACY.md). Each supported game mode must have recorded synthetic fixture tests and an authorized manual smoke test. Unsupported or changed contracts fall back to the original page. No feature or speed claim is considered achieved without test evidence.
