# Contributing

See [docs/CI-CD.md](docs/CI-CD.md) for branch and release policy. Open or reference an issue, branch from develop (feature/* or fix/*), add tests, inspect permission/privacy and performance differences, open PR against develop. Release branches target master with a back-merge; hotfixes start from master. No force push, no unreviewed changes to release branches. Use Conventional Commits and accurate changelog.

After bootstrap the canonical commands will be documented from the actual package scripts: frozen install, lint, typecheck, tests, browser-specific build/zip and E2E. Do not claim execution of not-yet-defined commands. CI proof, test logs and actual artifacts are required before merge. Source and fixtures must be reproducible and licensed; keep local/private files out of commits.

No unauthorized game automation, access-control bypass, or proprietary data redistribution. Preserve original user intent and native game logic. Review security-sensitive changes (permissions, bridge, network, storage, CI/publishing) explicitly. Do not include secrets or identifying data. Preserve author/signing settings and required co-author trailers.
