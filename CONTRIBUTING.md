# Contributing to CI Bloat Guard

Thank you for considering contributing to **ci-bloat-guard**!

## Development Setup

Requirements:
- Node.js 22+ (Node.js 24 LTS recommended — matches the GitHub Actions `node24` runtime and `vitest@5`)
- npm 10+

```bash
git clone https://github.com/chrischarli/ci-bloat-guard.git
cd ci-bloat-guard
npm install
```

## Common Commands

```bash
npm run typecheck   # Strict TypeScript check
npm test            # Run Vitest unit & integration test suite
npm run build       # Bundle dist/index.js and dist/cli.js via esbuild
```

> **Important:** GitHub Actions executes the compiled bundle in `dist/index.js`. Whenever you modify files under `src/`, run `npm run build` and commit the updated `dist/` artifacts. CI automatically verifies that `dist/` is in sync with `src/`.

## Great Ways to Contribute

1. **New Test Report Parsers** (`src/testReportParser.ts`) — e.g., Go `go test -json`, Rust `cargo-nextest` JSON, Playwright JSON, CTRF.
2. **Smarter Bloat Rules** (`src/bloatScanner.ts`) — Catching real-world AI test anti-patterns with zero/minimal false positives (always include both positive and negative unit tests!).
3. **Runner Pricing & Billing Improvements** (`src/pricing.ts`) — Supporting new GitHub-hosted runner SKUs or custom pricing presets.

## Pull Request Checklist

- [ ] Added or updated unit tests covering new behavior and edge cases.
- [ ] Ran `npm run typecheck`, `npm test`, and `npm run build`.
- [ ] Verified `dist/` is rebuilt and clean.
- [ ] Updated `README.md` if inputs, outputs, or rules changed.
