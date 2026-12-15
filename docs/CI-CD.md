# Development and release engineering

Status: initial blueprint and PR lifecycle checks are active. The extension CI implementation is in the phase-1 bootstrap PR: frozen install, Node 24/26, lint/typecheck/unit tests, Chrome/Firefox packages, manifest checks, web-ext lint and installed Chromium synthetic-fixture smoke. A real desktop Firefox/geckodriver synthetic-fixture lane is being added in the same PR; no Android runtime pass is claimed. Stage packages with SHA-256 for CI artifact upload. Android runtime checks, live-mode validation and store publishing remain separate acceptance gates. Never present an unconfigured pipeline as operational.

## GitFlow

Default branch is master (stable). develop is integration. feature/* and fix/* start from develop and merge via reviewed PR into develop. release/* starts from develop, freezes scope, bumps version and changelog, validates release artifacts and merges to master via PR; merge master back to develop. hotfix/* starts from master and returns via PR to master and develop. No force pushes, no direct code pushes to protected branches, no history rewrite or unsigned bypass. First README is the unavoidable bootstrap for an empty repository. Prefer merge commits for release boundaries and squash for feature PRs with provenance preserved. Use Conventional Commits; link issue, changelog, test evidence. Preserve user authorship and existing signing settings; add required co-author trailers. Connector-created commits may not support cryptographic signing: disclose and use maintainer's signed local workflow when required.

Repository owner must enable branch rulesets for master/develop: PR required, passing named CI checks, no force push/deletion, conversation resolution, review as appropriate for maintainer count. Restrict release environments to protected stable refs/tags and authorized maintainers. Do not bypass missing reviews or require impossible self-approval. Tag only a reviewed commit; validate tag ancestry in master. Secrets never available to PR/fork jobs.

## Mandatory issue-to-release lifecycle

1. Open or reuse a GitHub Issue before starting work. Define acceptance criteria, scope, dependencies and applicable tests. Use labels and milestones as appropriate; update the issue instead of creating duplicates.
2. Use one short-lived branch per coherent change, named feature/<issue>-<topic>, fix/<issue>-<topic>, release/<version> or hotfix/<issue>-<topic>. Only master and develop are permanent. Reuse an existing open branch/PR for follow-up fixes to that same task.
3. Every PR must link at least one open issue in this repository using a standalone line such as `Refs #2` or `Closes #2`. Include the actual commands, test results, artifacts and known limits. Automated dependency PRs also need an appropriate issue reference before merging. Do not equate opening an issue or PR with completing implementation.
4. GitHub Actions must run all applicable tests, builds, security/permission and release checks. Failed, missing, cancelled or skipped required checks block merge. Review the diff, verification evidence and CI for the exact head revision; honor any required reviews. Re-run after new commits.
5. Merge via PR only. Close completed issues with verified acceptance evidence; partial work keeps the issue open. GitHub closing keywords targeting develop may not auto-close because master is the default branch: explicitly close completed issues after verified integration, and link their eventual release. Do not close unfinished epics.
6. Delete the merged temporary head branch, after checking that no other open PR or unmerged work depends on it. For release/hotfix work, synchronize master back into develop through a PR; the merged temporary head can be deleted when no longer needed. Never delete master/develop or unmerged work. Verify the branch list after cleanup. Do not create a separate branch simply to record cleanup.
7. For releases, follow the version, tag, artifact, store approval and back-merge gates below. Link the release, CI run, related PRs and resolved issues. Failures produce a tracked issue rather than a silent workaround.

Enable the native GitHub setting **Automatically delete head branches** in Settings > General > Pull Requests. It is preferred over a privileged cleanup workflow. Confirm it is enabled before relying on it; if GitHub does not remove a merged head (for example it has dependent PRs), resolve dependencies and use the native Delete branch action. The repository administration setting and branch deletion are not writable through every connector; record any limitation and do not claim deletion without verification.

The PR lifecycle check validates issue references using read-only GitHub API calls. Make its named check required on both permanent branches using rulesets; the workflow by itself is not branch protection.

## CI gates (implementation PRs)

- Dependency install with pinned Node/pnpm and committed lockfile, frozen install; latest compatible stable dependencies via reviewed updates, no floating latest in release. Renovate after configuration (or Dependabot instead, never duplicate bots for same packages).
- Biome, strict typecheck, unit/contract tests, coverage thresholds, deterministic fixture data, secret scan and dependency review, CodeQL JS/TS if enabled, OSV/pnpm audit with triage, actionlint, manifest and permission diff checks.
- Build matrix: Chrome MV3 and Firefox MV3 (desktop + Android-compatible manifest), Node 26 LTS + Node 24 compatibility; Edge check when supported. Android support is required from bootstrap; include gecko_android and validated minimum versions, run web-ext lint and flag unsupported APIs. Use one Gecko artifact if compatibility permits. WXT explicit firefox --mv3. Validate output manifest, version, minimum browsers, CSP, exact origins and no remote executable code.
- Chromium E2E via Playwright bundled Chromium persistent context; Firefox via real Firefox + web-ext/appropriate driver. Do not claim Playwright's browser rendering fixture is a Firefox extension test. Add authorized Zen manual smoke, Windows/macOS/Linux checks and mandatory real Gecko Android smoke from bootstrap. Android lint on every PR; real runtime via ADB/web-ext on emulator/device for relevant changes and release gates; record a physical-device run before stable release. Do not mark mobile checks passed using only viewport simulation. Use synthetic fixtures, no live game submission in CI.
- Measure compressed/uncompressed packages, content entrypoint size, startup/cache/translation timings, observer behavior, leaks and extension idle network. Accessibility and screenshot checks against synthetic test pages.
- PR artifacts (ZIP for both browsers, source bundle, reports) with retention. Test results in check summary. Build provenance/SBOM (CycloneDX or SPDX), checksum manifest. Pin actions to verified full SHA, least-privilege GITHUB_TOKEN; no pull_request_target execution of untrusted code.

## Release pipeline

Stable vMAJOR.MINOR.PATCH tag on master triggers validation; alpha/beta/rc tags produce GitHub prereleases only (no automatic public store publication). Store-compatible manifest versions must be numeric, monotonic and mapped explicitly to SemVer; test collision-free mapping before first beta. Never upload an unsigned XPI as if signed. Release jobs build once from immutable commit and lockfile, test both outputs, generate source ZIP, SBOM, checksums and provenance, and publish GitHub Release only when green. Reuse identical tested packages for store submission. Separate jobs/environments for AMO and Chrome; explicit authorization before first live submission, optional approvals for stable updates, no stores from PR or prerelease. Concurrent runs serialize per store; query status first, don't cancel pending review or retry a mutating upload blindly. Record artifact SHA, version, listing ID, request status, review/publish state, store link. Review acceptance is asynchronous and is not equivalent to upload success. Independent retry/resume for each store without rebuilding. Release notes include compatibility, changes, permissions and privacy differences.

If publication fails, keep GitHub release artifacts and record failure. Roll forward a higher version for corrections; use store rollback where supported and appropriate, no silent overwrite of released artifacts. GitHub artifacts and source archives contain no credentials, player data, dev server/HMR or unreleased third-party data.

## Store setup and secret contract

Use [WXT publishing](https://wxt.dev/guide/essentials/publishing), verify the pinned CLI supports current APIs via dry-run and contract tests. Chrome Web Store API v2 is required (v1 deprecated and support ended October 15, 2026 according to official docs). First Chrome item/listing and privacy questionnaire must be created manually; API cannot create it. AMO: create initial listing, stable Gecko ID, desktop and Firefox Android compatibility, license and privacy disclosures, reviewer-readable source package and reproducible build instructions; verify current API/CLI support for listed submissions and source attachments. Keep desktop/mobile on one signed Gecko artifact/listing where supported; verify actual AMO Android availability before announcing it. Signed XPI only from Mozilla.

Recommended repository environments: chrome-production and firefox-production. Values below are project-defined names; the release adapter maps them to the pinned tool's documented inputs. Non-secret identifiers may be environment variables. Do not paste credentials in issues, logs, repo files or chat.

| Environment | Secret / variable | Meaning |
|---|---|---|
| chrome-production | CWS_PUBLISHER_ID (var) | Chrome Web Store publisher ID |
| chrome-production | CWS_EXTENSION_ID (var) | Existing listing ID |
| chrome-production | CWS_SERVICE_ACCOUNT_JSON (secret) | Dedicated service account credential, or keyless federated identity if verified supported |
| firefox-production | AMO_JWT_ISSUER (secret) | Mozilla API key/issuer |
| firefox-production | AMO_JWT_SECRET (secret) | Mozilla API secret |
| firefox-production | AMO_ADDON_ID (var) | Stable Gecko add-on ID, cross-check with manifest |

CWS v2 supports service accounts and OAuth 2.0. Prefer short-lived credentials / verified federation over long-lived key if feasible; scope publisher access, rotate/revoke keys, restrict deployment environment. Do not store runtime translation keys in CI. Store disclosure and AMO manifest data_collection_permissions must match actual optional cloud data transfer. The built-in Firefox consent feature applies to new AMO submissions from November 3, 2025; validate browser compatibility and permissions. Never declare none for mandatory transmitted data. No analytics by default.

## Integrations to enable

GitHub Actions, repository rulesets, security alerts/dependency graph, CodeQL and secret scanning where available, Renovate or Dependabot, issue/PR templates, release and store environments, attestations. Settings requiring administrative API/UI access are maintainer tasks; verify rather than assuming enabled. GitHub Releases and source bundle for AMO. Edge Add-ons later with its own publisher configuration; same tested Chromium source, target-specific validation.

Official sources: [CWS API v2](https://developer.chrome.com/docs/webstore/api), [CWS authorization](https://developer.chrome.com/docs/webstore/using-api), [AMO submission](https://extensionworkshop.com/documentation/publish/submitting-an-add-on/), [Firefox consent](https://extensionworkshop.com/documentation/develop/firefox-builtin-data-consent/), [WXT publishing](https://wxt.dev/guide/essentials/publishing), [GitHub action pinning](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/find-and-customize-actions).

Desktop Gecko fixture: Firefox 153+ rejects WebDriver navigation to privileged extension pages unless the test driver explicitly opts in. The test starts geckodriver with --allow-system-access on loopback only, a disposable browser profile and a local HTTPS fixture; never use this flag for a personal browser or change the extension manifest to accommodate tests. See [Mozilla Bug 2048451](https://bugzilla.mozilla.org/show_bug.cgi?id=2048451) and [geckodriver flags](https://source.firefox.dev/docs/testing/geckodriver/Flags.html).
