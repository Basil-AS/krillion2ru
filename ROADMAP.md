# Roadmap and release gates

Each phase is an epic; use small feature branches and PRs. Dates and release versions are planning targets, not promises. Only supported/verified features enter release notes.

| Phase | Proposed channel | Scope | Exit criteria |
|---|---|---|---|
| 0 | project blueprint | product, architecture, design, research, GitFlow, baseline CI | reviewed docs and actionable backlog |
| 1 | 0.1.0-alpha | WXT MV3, TS, desktop + Android-compatible builds, options, adapter skeleton, protocol research framework, package/test workflows | pinned lockfile, Chromium and Gecko packages, Android lint and real-runtime install/smoke, no store publication |
| 2 | 0.2.0-alpha | Daily Dive protocol research, native UI, RU catalog, question and input translation, one-action submit, official correction | verified contracts, race tests, desktop + Android keyboard/IME, offline fallback, native behavior preserved |
| 3 | 0.3.0-alpha | entity resolver, licensed sources, native Chromium translator, Gecko-compatible provider/optional local engine, opt-in cloud, cache | corpus benchmark, provider limits, consent/permission regression, latency and mobile capability checks |
| 4 | 0.4.0-alpha | Unlimited/Archive/Packs, Party adapter, results and safe export | distinct mode tests, validated contracts, no unsupported features claimed |
| 5 | 0.9.0-beta | visual polish, compatibility, perf, privacy, security, accessibility, packaging | beta artifacts, Firefox Android actual runtime and device acceptance, desktop smoke matrix, reproducible source bundles |
| 6 | 1.0.0 | first Firefox Desktop/Android and Chrome store listings and stable releases | approvals, credentials, AMO Android compatibility, official review, release assets and provenance |
| 7 | 1.x | Edge, separate PlayDaily adapter, additional language/source support | individual acceptance and store compliance |

## Sequencing

P0 first: bootstrap and CI including Firefox Android, systematic native-client and protocol research, game state/adapter, localization and safe low-latency translation pipeline. Speed and seamlessness are acceptance gates from the first vertical slice, not postponed to polish. Provider/entity work after state model. Additional modes and completed results after core works. Do not spend the first release on cosmetic panels, excessive third-party providers, server hosting or an enormous offline answer bank. Keep the game client lean.

Release gates in [docs/CI-CD.md](docs/CI-CD.md) and [docs/TESTING.md](docs/TESTING.md). Track implementation status in GitHub Issues/PRs; avoid marking work done based on specs alone.
