# Changelog

## Unreleased — 0.1.0-alpha.1 candidate

- Establish WXT MV3 build targets for Chrome and Firefox, including a candidate Android compatibility declaration.
- Add a small exact navigation-label catalog and reversible root-scoped DOM localization.
- Add responsive local enable/disable settings with synchronized state and no external translation requests.
- Add unit tests, installed Chromium fixture smoke, manifest checks, Gecko lint, and CI package artifacts.

This is a development candidate, not an announced or store-published release. Real Firefox/Zen/Android installation tests and live Krillion contract validation are still required.

### Bootstrap follow-up

- Fix navigation remount/disposal and reversible localization when React moves or replaces labels; ignore extension-owned text mutations and preserve excluded live/editable controls.
- Introduce an independent cancellation-aware game state engine and candidate read-only Daily/verdict parsers; neither is connected to live gameplay yet.
- Add shared synthetic browser fixtures and a real installed desktop Firefox test via geckodriver. Android and live-site checks remain separate.

- Add a dedicated actual Firefox Android emulator CI lane using the production Gecko package and a fixed official Firefox APK. Compatibility remains unverified until the job passes; a physical-device run is still required for stable release.

- Fix Android CI provisioning: install platform-tools and the emulator explicitly and configure PATH; verify the fixed test APK digest.
