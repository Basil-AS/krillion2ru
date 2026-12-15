# Krillion research notes and integration boundaries

Reference service: https://krillion.io/. This is a technical map, not an official API specification. The server source, precise fuzzy matching algorithm, all party messages and contracts of every mode remain unverified. Read-only integration must tolerate changes. Do not treat unofficial clones as the original.

## Evidence map

| Interface / feature | Evidence | Integration |
|---|---|---|
| Daily questions, date, reset, prompt IDs | Observed site behavior and Krillion Bench client | Read only; validate schema; avoid extra polling |
| Native answer acceptance, correction, rejection, tiers | Game behavior and independent TypeScript API client | Observe official verdict; keep native submission path |
| Completed-round review, aliases, score and tier | Browser-delivered React Flight review props observed after completion | Local explicit export; no scraping unplayed rounds or bypassing reveal gates |
| Popularity aggregates | Browser-observed JSON | Distinguish aggregate counts from official score |
| Next.js/RSC/Server Actions | Observed client markup and response media type | Treat serialized content as data, not code; avoid dependency on unstable action IDs |
| Party state | Public third-party implementation and visible game UI | Verify authorized session events; use read-only observations, DOM fallback |
| Archive, themed packs, Unlimited | UI/public product descriptions | Discover and test independently |
| PlayDaily | Separate service and third-party adapters | Separate adapter and contracts |

Known endpoint names from observed normal traffic or public research: GET /api/today, POST /api/submit, GET /api/answer-count, GET /api/answer-popularity, GET /api/calibration, GET /api/announcements/current, POST /api/today/complete; historical /api/reveal and POST / for review actions. Method and behavior can change. Do not rely on undocumented interfaces for mutating game state. No probing, bulk answer harvesting, replay of authenticated sessions, or automatic submissions. Export only normally revealed results for the current user's completed session. No endpoint payloads with player IDs, cookies or tokens are committed.

Public review properties observed: promptId, playerAnswer, answers (answer, displayAnswer, aliases, tier, score, quip). Optional fields may use Flight's undefined marker. UI may render only an initial slice of the data; validate expected vs observed count. Popularity counts are not the same as rarity. Preserve all original names and source labels. Example: official Russian release title vs generic machine translation of a film is an entity resolution problem.

Rarity tiers observed in independent client: plankton 10, tooclever 15, schooler 30, rare 60, deepcut 85, krillion 100. Treat actual official returned score as authoritative, do not recompute or manipulate it. A schema change is a compatibility event, not an excuse to override the game.

## External projects reviewed

Study patterns, do not copy code or redistribute data without reviewing licenses and source rights. Some projects implement automatic play; those features are outside this project's scope.

| Repository | Useful engineering ideas |
|---|---|
| [Krillion Bench](https://github.com/imomadjid/krillion-bench) | typed contracts, validation and error classes |
| [Krillion Answers](https://github.com/Microhx/krillion-answers) | schema, provenance and aggregate-vs-official distinction; dataset rights separate |
| [Krillion Dataset](https://github.com/StruggleYang/krillion-dataset) | incremental archival format and count checks |
| [OpenKrillion](https://github.com/VulcanEon/openkrillion.com-service) | separate open-source implementation, timing ownership and tests; not original source |
| [fwsoapy/krillion-solver](https://github.com/fwsoapy/krillion-solver) | fixture-based browser simulation and mode detection |
| [odehamer/krillion-helper](https://github.com/odehamer/krillion-helper) | Shadow DOM, input integration and background/provider separation |
| [chrys5/krillionbot](https://github.com/chrys5/krillionbot) | cancellable controller, page bridge, synthetic browser tests |
| [sammypars/Krillion](https://github.com/sammypars/Krillion) | Unicode normalization and alias collision handling in independent implementation |
| [p0rt1k/krillion-answer-helper](https://github.com/p0rt1k/krillion-answer-helper) | PlayDaily data separation and schemas |
| [owenHochwald/krillion-solver](https://github.com/owenHochwald/krillion-solver) | portable JSON/CLI presentation patterns |
| [Lithanium/krillion-bot](https://github.com/Lithanium/krillion-bot) | score history without direct gameplay access |
| [Daily Dive Shared](https://github.com/pavan2184/daily-dive-shared) | consent-based result sharing and deduplication |

The Microhx data notice says daily reveal data changed source in December 2026; later popularity-derived tiers are not official. Do not use any third-party archive as a canonical live answer bank. Reference URLs are pointers, not endorsements or licenses.

## Detailed source and contract plan

See [REFERENCE-PROJECTS.md](REFERENCE-PROJECTS.md) for reviewed upstream files, adoption decisions and limitations, and [INTEGRATION-RESEARCH.md](INTEGRATION-RESEARCH.md) for a mode-by-mode evidence registry and verification protocol. Public FAQ confirms aggregation of answer sets, alias-based correction, and mixed rarity curation; it does not specify the backend algorithm. Current direct access to /api/today from the research browsing environment was unavailable. The endpoint contract therefore remains based on earlier normal-client observation and public third-party code, pending fresh authorized captures.

## Open research tasks

Capture consented, redacted, minimal fixtures for each supported mode using normal browser operation. Establish route/state detection and selectors; verify contract schema, round changes, correction transitions and party disconnects. Check public policies before enabling any network bridge. No private traffic dumps, raw user answers or proprietary assets in the repository. Publish only synthetic fixtures or authorized/licensed samples.
