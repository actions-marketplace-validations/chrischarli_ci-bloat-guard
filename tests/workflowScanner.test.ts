import { describe, expect, it } from 'vitest';
import { isWorkflowFile, scanWorkflowFile } from '../src/workflowScanner';
import { PullRequestDiffFile } from '../src/types';

describe('workflowScanner', () => {
  it('matches only .github/workflows YAML files', () => {
    expect(isWorkflowFile('.github/workflows/ci.yml')).toBe(true);
    expect(isWorkflowFile('.github/workflows/release.yaml')).toBe(true);
    expect(isWorkflowFile('.github/dependabot.yml')).toBe(false);
    expect(isWorkflowFile('src/ci.yml')).toBe(false);
  });

  it('flags runner switches to macOS and large Linux runners as high severity while ignoring same-tier upgrades', () => {
    const switchFile: PullRequestDiffFile = {
      filename: '.github/workflows/ci.yml',
      status: 'modified',
      additions: 2,
      deletions: 1,
      patch: `@@ -10,4 +10,5 @@
 jobs:
   test:
-    runs-on: ubuntu-latest
+    runs-on: macos-latest
   bench:
+    runs-on: ubuntu-latest-8-cores`,
    };

    const findings = scanWorkflowFile(switchFile);
    expect(findings).toHaveLength(2);
    expect(findings[0].ruleId).toBe('workflow-expensive-runner');
    expect(findings[0].severity).toBe('high');
    expect(findings[0].line).toBe(12);
    expect(findings[0].message).toContain('10x per-minute cost');
    expect(findings[1].ruleId).toBe('workflow-expensive-runner');
    expect(findings[1].severity).toBe('high');
    expect(findings[1].line).toBe(14);

    // Same-tier upgrade (macos-14 -> macos-15) must NOT trigger a false positive
    const sameTierUpgrade: PullRequestDiffFile = {
      filename: '.github/workflows/mac.yml',
      status: 'modified',
      additions: 1,
      deletions: 1,
      patch: `@@ -5,3 +5,3 @@
   ios:
-    runs-on: macos-14
+    runs-on: macos-15`,
    };
    expect(scanWorkflowFile(sameTierUpgrade)).toHaveLength(0);
  });

  it('flags matrix combination explosions and expensive matrix runners', () => {
    const file: PullRequestDiffFile = {
      filename: '.github/workflows/test.yml',
      status: 'modified',
      additions: 6,
      deletions: 2,
      patch: `@@ -12,6 +12,10 @@
     strategy:
       matrix:
-        os: [ubuntu-latest]
-        node: [22]
+        os: [ubuntu-latest, windows-latest, macos-latest]
+        node: [18, 20, 22, 24]
     runs-on: \${{ matrix.os }}`,
    };

    const findings = scanWorkflowFile(file);
    const rules = findings.map((f) => f.ruleId);
    expect(rules).toContain('workflow-expensive-runner');
    expect(rules).toContain('workflow-matrix-expansion');

    const matrixFinding = findings.find((f) => f.ruleId === 'workflow-matrix-expansion');
    expect(matrixFinding?.severity).toBe('high');
    expect(matrixFinding?.message).toContain('from 1 to 12 combinations');
  });

  it('flags removed concurrency cancellation and removed dependency cache, but ignores cache version bumps', () => {
    const removedBoth: PullRequestDiffFile = {
      filename: '.github/workflows/ci.yml',
      status: 'modified',
      additions: 1,
      deletions: 5,
      patch: `@@ -6,12 +6,8 @@
-concurrency:
-  group: ci-\${{ github.ref }}
-  cancel-in-progress: true
 jobs:
   test:
     runs-on: ubuntu-latest
     steps:
       - uses: actions/setup-node@v7
         with:
           node-version: 24
-          cache: npm
+      - run: npm ci`,
    };

    const findings = scanWorkflowFile(removedBoth);
    const rules = new Set(findings.map((f) => f.ruleId));
    expect(rules.has('workflow-removed-concurrency')).toBe(true);
    expect(rules.has('workflow-removed-cache')).toBe(true);

    // Upgrading actions/cache@v3 -> actions/cache@v4 must NOT flag cache removal
    const cacheBump: PullRequestDiffFile = {
      filename: '.github/workflows/ci.yml',
      status: 'modified',
      additions: 1,
      deletions: 1,
      patch: `@@ -20,3 +20,3 @@
       - name: Cache deps
-        uses: actions/cache@v3
+        uses: actions/cache@v4`,
    };
    expect(scanWorkflowFile(cacheBump)).toHaveLength(0);
  });

  it('honors inline and next-line ci-bloat-guard-ignore comments in workflow YAML', () => {
    const ignoredFile: PullRequestDiffFile = {
      filename: '.github/workflows/release.yml',
      status: 'added',
      additions: 7,
      deletions: 0,
      patch: `@@ -0,0 +1,7 @@
+jobs:
+  mac-build:
+    runs-on: macos-latest # ci-bloat-guard-ignore
+  win-build:
+    # ci-bloat-guard-ignore-next-line
+    runs-on: windows-latest
+    steps: []`,
    };
    expect(scanWorkflowFile(ignoredFile)).toHaveLength(0);
  });

  it('skips deleted workflow files cleanly', () => {
    const deleted: PullRequestDiffFile = {
      filename: '.github/workflows/legacy.yml',
      status: 'removed',
      additions: 0,
      deletions: 30,
      patch: `@@ -1,3 +0,0 @@
-concurrency:
-  cancel-in-progress: true
-  cache: npm`,
    };
    expect(scanWorkflowFile(deleted)).toHaveLength(0);
  });
});
