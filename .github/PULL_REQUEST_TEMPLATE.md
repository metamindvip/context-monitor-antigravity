## Summary
<!-- Describe what this PR changes and why. -->

## Verification checklist
- [ ] Rebuilt bundles cleanly on Node.js 20+ (`cd plugin && npm ci && npm run build`) with zero warnings or errors.
- [ ] Passed the full automated regression suite (`node tests/verify-all.mjs`).
- [ ] Validated the plugin manifest with the local fallback (`node scripts/validate-plugin-fallback.mjs`) and, when available, `agy plugin validate --strict plugin`.
- [ ] Verified no personal paths, credentials, or private project names were introduced.
- [ ] Preserved all non-negotiable invariants (`docs/PLATFORM_BOUNDARIES.md`, zero `sendMessage`, pure-read `analyzeConversation()`, and synchronized `version` across all 5 manifests if bumped).
- [ ] I agree to the Contributor License Grant in `CONTRIBUTING.md` at the repository root (also linked in GitHub's contributing guidelines banner above this pull request).
