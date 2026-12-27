# Candidate scope: 0.9.0-beta.5

Release preparation only; no tag, store submission or claim of publication. The feature PR targets develop. Start release/0.9.0-beta.5 from reviewed, integrated develop after required checks, then bump package.json and changelog, verify manifest mapping (0.9.0.205), build the release archives from the immutable commit, review and merge into master. Follow CI-CD.md; prerelease tags produce GitHub prereleases only.

## Proposed release notes
- Automatic runtime provider failover with per-service deadlines and cooldowns, visible reserve source and automatic return to the primary on a later request.
- Native-game-compatible Russian answer workflow with Auto, Translate, readable ASCII transliteration and Original.
- Configurable keyboard controls and touch-accessible manual choice; no autonomous submit.
- Opt-in comparison of selected online providers with an available local engine; deduplicated variants, elapsed time, conservative automatic policy.
- Optional visible-question context for DeepL; no context sent to other engines.
- Preliminary isolated 6/24-case online comparison in Options; per-direction metrics and reference examples, not a statistically sufficient ranking.
- Translation corrections, bilingual question typography, aligned answer strip, Party and menu localization and thematic routes.

## Required checks before release
- Exact reviewed head: typecheck, lint, unit/release tests, Chrome/Firefox MV3 packages, manifest and resource budgets.
- Installed-extension Chromium and desktop Firefox tests; Android 142/161 runtime matrix; real accessible gameplay modes and physical-device/Zen checks remain separate.
- No new host permissions, credentials, actual game history, private test outputs, or autonomous submission.
- Verify source ZIP, SBOM, checksums and store metadata. Do not distribute unsigned Gecko packages as signed installers.
- Known limits: no full 160+ sample expert benchmark, no measured live provider ranking, no progressive candidate stream. Automatic selection is deliberately conservative; conflicting translations require a choice.
