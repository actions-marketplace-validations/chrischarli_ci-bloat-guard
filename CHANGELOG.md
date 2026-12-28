# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.3.0] - 2026-12-28

### Added
- **Workflow YAML cost-spike static guard (#32)**: Automatically scans PR edits to `.github/workflows/*.{yml,yaml}` (`enable-workflow-scan: true` by default; CLI `--no-workflow-scan`) to flag:
  - `workflow-expensive-runner`: Runner switches/additions to higher-cost tiers (`macos-*` 10×, `ubuntu-*-8-cores` 4×+, `windows-*` 2×) while ignoring same-tier version bumps (e.g., `macos-14` → `macos-15`).
  - `workflow-matrix-expansion`: Sharp `strategy.matrix` combination growth multiplying CI jobs per PR.
  - `workflow-removed-concurrency`: Removing `concurrency` or disabling `cancel-in-progress: true`.
  - `workflow-removed-cache`: Removing `actions/cache` or `setup-*` cache inputs without a replacement.
- **Assertionless AI test detection (`assertionless-test`, #32)**: Flags newly added multi-statement test blocks that contain no obvious assertions (`expect`, `assert`, `pytest.raises`, `t.Error`, `assert_eq!`, etc.) while skipping explicit smoke tests and ignore directives.
- **Monthly CI cost projection (#23, closes #5)**: Added `enable-monthly-projection`, `monthly-runs-estimate`, `projection-window-days`, and `monthly-cost-delta-usd` output to project monthly compute spend deltas from recent 7–30 day workflow run cadence (with a conservative `<7d` floor and zero extra API calls when disabled).
- **CTRF JSON & Rust libtest JSONL parsers (#29, closes #24)**: Added native parsing for Common Test Report Format (CTRF) JSON and `cargo test --format json` JSONL streams alongside JUnit XML, Jest/Vitest JSON, Go JSONL, and Playwright JSON (thanks to [@GlidedWizard](https://github.com/GlidedWizard)).
- **Public `npmjs.org` distribution & showcase docs**: Added `npx ci-bloat-guard` quickstart docs, npm badges, and a high-impact PR comment preview (`docs/pr-comment-caught-bloat.png`).

### Security & Maintenance
- **Security dependency update (#31)**: Upgraded `fast-xml-parser` to `5.12.2` and rebuilt `dist/` bundles (`npm audit`: 0 vulnerabilities).
- **Contributing guide update**: Documented Node.js 22+ / 24 LTS local development requirement matching `vitest@5` and GitHub Actions `node24`.

## [0.2.3] - 2026-12-25

### Added
- **Native Go & Playwright JSON test report parsers**: Added built-in parsing for `go test -json` (`.jsonl`) events and Playwright JSON reports (including nested suites, retry duration summation, and expected/flaky/unexpected outcomes) alongside JUnit XML and Jest/Vitest JSON (thanks to [@Anshieee](https://github.com/Anshieee) in #20, closes #6).
- **Multi-channel npm distribution in Release workflow**: Automatically packs and attaches a slim `ci-bloat-guard-<version>.tgz` npm tarball to each GitHub Release, publishes `@chrischarli/ci-bloat-guard` to GitHub Packages npm registry, and optionally publishes to npmjs.org when `NPM_TOKEN` or `ENABLE_NPMJS_PUBLISH` is configured.

### Fixed
- **Template literal `${...}` interpolation scanning**: Unmasks executable code inside JavaScript/TypeScript template interpolations (including nested braces and nested template literals) so `hardcoded-sleep` and `unmocked-network` detect calls inside `${...}` while keeping surrounding template text ignored (thanks to [@k9ddo](https://github.com/k9ddo) in #16, closes #3).
- **JavaScript/TypeScript regex literal masking**: Properly masks JS/TS regex literals containing quotes and character classes (while preserving division operators and TS non-null assertions like `a! / b`) so subsequent `sleep()` / `waitForTimeout()` calls on the same line are no longer hidden (thanks to [@Anshieee](https://github.com/Anshieee) in #21, closes #7).

## [0.2.2] - 2026-12-22

### Added
- **Inline PR Files Changed annotations**: Emits GitHub Actions `warning`/`notice` annotations (`file` + `startLine`) for detected test bloat findings directly on PR diffs.
- **README status badges**: Added CI status, GitHub Marketplace, Release, and License badges.

### Performance
- **Scoped test-report glob traversal**: `resolveReportFiles` now scopes directory traversal to the static glob prefix (e.g. `reports/` for `reports/**/*.xml`) instead of walking the entire repository tree (thanks to [@sapeya-dev](https://github.com/sapeya-dev) in #17).

### Security & Maintenance
- **Zero-vulnerability dependency upgrades (#18)**: Upgraded `@actions/core` to v3, `@actions/github` to v9, `fast-xml-parser` to v5, TypeScript to v7, Vitest to v5, and esbuild to v0.28 (`npm audit`: 0 vulnerabilities).
- **CI workflow updates (#8–#11)**: Updated GitHub Actions workflow actions (`checkout`, `setup-node`, `upload-artifact`, `download-artifact`) to latest major versions and grouped future `github-actions` Dependabot updates.
- **CLI & docs polish**: Fixed untracked file trailing-newline line count in local CLI and added live PR preview screenshot & Known Limitations docs.

## [0.2.1] - 2026-12-19

### Fixed
- **String-literal false positives in static bloat scanner**: Masked single-line strings, template literals, Python triple-quoted strings, and comments before checking `hardcoded-sleep` and `unmocked-network`, eliminating false positives on test fixtures/assertions containing code strings.
- **Inline ignore directives**: Added `ci-bloat-guard-ignore` and `ci-bloat-guard-ignore-next-line` comment support.
- **Batched GraphQL `byteSize` lookup**: Replaced sequential REST `getBlob` calls with batched GraphQL `Blob.byteSize` queries (no base64 content downloads), keeping concurrent REST fallback.
- **Workflow jobs pagination**: Paginates `listJobsForWorkflowRun` beyond 100 jobs for large matrix workflows.
- **PR-only workflow baseline fallback**: Falls back to recent successful `pull_request` runs when a workflow never runs on base-branch pushes.
- **Zero-match test report warnings**: Surfaces an explicit warning and report note when `test-report-paths` / `--reports` matches zero readable report files.
- **Package & build alignment**: Included full `dist/` in `package.json` `files`, bumped Action esbuild target to `node24` and `@types/node` to `^24`, added `setup-node` to `release.yml`, and upgraded workflow actions to `v5`.

## [0.2.0] - 2026-12-19

### Fixed
- **Node 24 GitHub Actions runtime**: Updated `action.yml` from `node20` to `node24` (following GitHub Actions' removal of Node 20 runners in September 2026).
- **Accurate in-progress job exclusion & baseline guarding**: Excluded all incomplete/in-progress jobs in `pull_request` mode regardless of job display name (`job.name` vs `github.job` ID), and skipped misleading partial-run baseline comparisons when sibling jobs have not yet finished.
- **Exact fixture/snapshot sizes in `workflow_run` mode**: `fetchPrDiffFiles` now queries the GitHub Git Blobs API for modified/added fixture and snapshot files so `oversized-fixture` detects large, binary, or lightly edited fixtures even without a PR checkout.
- **Failed test status badge**: Reports now display `❌ Test Failures Detected` (with a warning callout) whenever `failedTests > 0`, instead of showing `✅ Healthy`.
- **Unified diff parsing for `++` / `--` lines**: Fixed `extractAddedLinesFromPatch` and `parseRawUnifiedDiff` so added lines starting with `++` (e.g. `++i;`) inside diff hunks are no longer dropped as file headers.
- **Fixture vs. test line classification**: Excluded `.snap` and fixture files from `addedTestLines`, `testFilesChanged`, and `test-to-source-ratio` calculations so fixtures are only evaluated by `oversized-fixture`.
- **Brace glob support**: Added `{a,b}` brace expansion in `testReportParser` and brace-aware input splitting so patterns like `reports/*.{xml,json}` work seamlessly.
- **Local CLI untracked file scanning**: `ci-bloat-guard` CLI now scans untracked test and fixture files (`git ls-files --others --exclude-standard`) in addition to tracked `git diff` changes.
- **Package metadata & CLI docs**: Added `files` field to `package.json` and updated README CLI instructions to use working `npx github:chrischarli/ci-bloat-guard` invocation.

### Added
- **Wall-clock duration vs. Total job compute**: Separately reports end-to-end wall-clock span (`wall-clock-duration-sec` output) alongside summed job compute time (`total-duration-sec`).
- **Automated release workflow**: Added `.github/workflows/release.yml` to verify builds and maintain floating major tags (`v0`).
- **Expanded test coverage**: Added unit and integration tests for `src/index.ts`, `src/cli.ts`, and all P0/P1 regression cases.

## [0.1.0] - 2026-12-16

### Added
- CI duration, GitHub Actions per-job ceiling billable minutes, and estimated compute cost calculation.
- Base-branch rolling average baseline comparison (`duration-delta-sec`, `duration-delta-pct`, `cost-delta-usd`).
- Test report parsers for JUnit XML (including nested suites) and Jest / Vitest JSON reports with slow-test ranking.
- PR diff static scanner for AI-generated test bloat:
  - `hardcoded-sleep`
  - `unmocked-network`
  - `oversized-fixture`
  - `duplicate-test-block`
  - `test-to-source-ratio`
- Configurable budget gates (`max-duration-increase-pct`, `max-cost-usd`, `max-bloat-findings`).
- Sticky PR summary comment upserting (`<!-- ci-bloat-guard -->`) and GitHub Actions Job Summary output.
- Local CLI (`ci-bloat-guard`) for pre-push diff scanning and test report analysis.
