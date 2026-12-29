import { describe, expect, it } from 'vitest';
import {
  extractAddedLinesFromPatch,
  maskStringsAndComments,
  parseRawUnifiedDiff,
  scanPullRequestDiff,
} from '../src/bloatScanner';
import { PullRequestDiffFile } from '../src/types';

describe('bloatScanner', () => {
  it('extends test-file globs, preserving built-ins and fixture precedence', () => {
    const entries: PullRequestDiffFile[] = ['qa/check.ts', 'qa/deep/check.ts', 'tests/core.test.ts', 'src/check.ts', 'qa/fixtures/data.json'].map(
      (filename) => ({ filename, status: 'added', additions: 1, deletions: 0,
        patch: '@@ -0,0 +1 @@\n+await page.waitForTimeout(2000);', sizeBytes: 1 })
    );
    const base = { maxFixtureKb: 100, maxTestToSrcRatio: 5, minTestLinesForRatio: 150 };
    const before = scanPullRequestDiff(entries, base);
    expect(before.testFilesChanged).toBe(1);
    const after = scanPullRequestDiff(entries, { ...base, testFilePatterns: ['qa/**'] });
    expect(after.testFilesChanged).toBe(3);
    expect(after.addedTestLines).toBe(3);
    expect(after.addedSourceLines).toBe(1);
    expect(after.findings.filter((f) => f.ruleId === 'hardcoded-sleep').map((f) => f.file))
      .toEqual(['qa/check.ts', 'qa/deep/check.ts', 'tests/core.test.ts']);
  });

  it('combines custom test patterns with ignored paths', () => {
    const files: PullRequestDiffFile[] = ['qa/keep.ts', 'qa/skip.ts'].map(filename => ({
      filename, status: 'added', additions: 1, deletions: 0,
      patch: '@@ -0,0 +1 @@\n+await page.waitForTimeout(2000);',
    }));
    const result = scanPullRequestDiff(files, {
      maxFixtureKb: 100, maxTestToSrcRatio: 5, minTestLinesForRatio: 150,
      testFilePatterns: ['qa/**'], ignorePaths: ['qa/skip.ts'],
    });
    expect(result.testFilesChanged).toBe(1);
    expect(result.addedTestLines).toBe(1);
    expect(result.findings.map(f => f.file)).toEqual(['qa/keep.ts']);
  });

  it('excludes ignored paths from findings and counts while selectively disabling rules', () => {
    const testFile = (filename: string, content: string): PullRequestDiffFile => ({
      filename, status: 'added', additions: 1, deletions: 0,
      patch: '@@ -0,0 +1,1 @@\n+' + content,
    });
    const warnings: string[] = [];
    const result = scanPullRequestDiff([
      testFile('e2e/legacy.test.ts', 'await page.waitForTimeout(2000);'),
      testFile('tests/keep.test.ts', 'await page.waitForTimeout(2000); await fetch("https://api.stripe.com/v1/charges");'),
      testFile('tests/foo.generated.test.ts', 'await fetch("https://api.stripe.com/v1/charges");'),
      testFile('src/ignored.ts', 'const x = 1;'),
      testFile('src/kept.ts', 'const x = 1;'),
      { filename: 'tests/fixtures/big.snap', status: 'added', additions: 0, deletions: 0, sizeBytes: 204800 },
    ], {
      maxFixtureKb: 100, maxTestToSrcRatio: 0.5, minTestLinesForRatio: 1,
      ignorePaths: ['e2e/**', '**/*.generated.test.ts', 'src/ignored.ts'],
      disabledRules: ['hardcoded-sleep', 'test-to-source-ratio', 'unknown-rule'],
      warn: (message) => warnings.push(message),
    });
    expect(result.filesScanned).toBe(3);
    expect(result.testFilesChanged).toBe(1);
    expect(result.addedTestLines).toBe(1);
    expect(result.addedSourceLines).toBe(1);
    expect(result.testToSourceRatio).toBe(1);
    expect(result.findings.map((finding) => finding.ruleId)).toEqual(['unmocked-network', 'oversized-fixture']);
    expect(warnings).toEqual(['Unknown disabled rule ID: unknown-rule']);
  });

  it('extracts accurate line numbers and preserves added lines starting with ++', () => {
    const patch = `--- a/tests/counter.test.ts
+++ b/tests/counter.test.ts
@@ -10,2 +10,5 @@
 const a = 1;
+++i;
+const b = 2;
+time.sleep(5)
 const c = 3;`;

    const added = extractAddedLinesFromPatch(patch);
    expect(added).toEqual([
      { lineNumber: 11, content: '++i;' },
      { lineNumber: 12, content: 'const b = 2;' },
      { lineNumber: 13, content: 'time.sleep(5)' },
    ]);
  });

  it('ignores sleep and HTTP calls inside string literals, template strings, triple quotes, and ignore comments', () => {
    const files: PullRequestDiffFile[] = [
      {
        filename: 'tests/scanner_fixtures.test.ts',
        status: 'modified',
        additions: 14,
        deletions: 0,
        patch: `@@ -1,0 +1,14 @@
+expect(row.content).toBe('time.sleep(5)');
+const sample = 'it("sleeps", async () => {\\n  await page.waitForTimeout(2000);\\n});';
+const templateFixture = \`
+  await page.waitForTimeout(3000);
+  await fetch("https://api.stripe.com/v1/charges");
+\`;
+expect(msg).toContain("fetch('https://api.github.com/repos')");
+await page.waitForTimeout(3000); // ci-bloat-guard-ignore
+// ci-bloat-guard-ignore-next-line
+await fetch("https://api.stripe.com/v1/charges");
+/* block comment
+   time.sleep(99)
+*/
+const ok = 1;`,
      },
      {
        filename: 'tests/test_py_strings.py',
        status: 'added',
        additions: 6,
        deletions: 0,
        patch: `@@ -0,0 +1,6 @@
+SAMPLE = """
+time.sleep(10)
+requests.get("https://api.stripe.com/v1/charges")
+"""
+x = "time.sleep(2)"
+time.sleep(1)  # ci-bloat-guard-ignore`,
      },
    ];

    const result = scanPullRequestDiff(files, {
      maxFixtureKb: 100,
      maxTestToSrcRatio: 5,
      minTestLinesForRatio: 150,
    });

    expect(result.findings).toHaveLength(0);
  });

  it('still detects real sleep and external HTTP calls placed after string literals on the same line', () => {
    const masked = maskStringsAndComments(
      [{ lineNumber: 1, content: `const s = 'time.sleep(1)'; await fetch("https://api.stripe.com/v1");` }],
      'tests/mixed.test.ts'
    );
    expect(masked[0]).not.toContain('time.sleep');
    expect(masked[0]).toContain('await fetch');

    const result = scanPullRequestDiff(
      [
        {
          filename: 'tests/mixed.test.ts',
          status: 'modified',
          additions: 1,
          deletions: 0,
          patch: `@@ -1,0 +1,1 @@
+const s = 'time.sleep(1)'; await fetch("https://api.stripe.com/v1");`,
        },
      ],
      {
        maxFixtureKb: 100,
        maxTestToSrcRatio: 5,
        minTestLinesForRatio: 150,
      }
    );

    expect(result.findings).toHaveLength(1);
    expect(result.findings[0].ruleId).toBe('unmocked-network');
  });

  it('unmasks code inside template literal ${...} interpolations including nested braces', () => {
    const masked = maskStringsAndComments(
      [
        {
          lineNumber: 1,
          content: 'const x = `prefix ${await fetch("https://api.example.com/v1", { method: "GET" })} tail`;',
        },
        {
          lineNumber: 2,
          content: 'const y = `outer ${`inner ${page.waitForTimeout(1000)}`} done`;',
        },
      ],
      'tests/template.test.ts'
    );
    expect(masked[0]).toContain('await fetch');
    expect(masked[0]).not.toContain('prefix');
    expect(masked[0]).not.toContain('tail');
    expect(masked[1]).toContain('page.waitForTimeout(1000)');
    expect(masked[1]).not.toContain('outer');
    expect(masked[1]).not.toContain('done');
  });

  it('flags sleeps and network calls inside template literal interpolations', () => {
    const result = scanPullRequestDiff(
      [
        {
          filename: 'tests/interpolation.test.ts',
          status: 'modified',
          additions: 2,
          deletions: 0,
          patch: `@@ -1,0 +1,2 @@
+const a = \`waited \${await page.waitForTimeout(3000)}\`;
+const b = \`body \${await fetch("https://api.stripe.com/v1/charges")}\`;`,
        },
      ],
      { maxFixtureKb: 100, maxTestToSrcRatio: 5, minTestLinesForRatio: 150 }
    );

    expect(result.findings.map((f) => [f.ruleId, f.line])).toEqual([
      ['hardcoded-sleep', 1],
      ['unmocked-network', 2],
    ]);
  });

  it('flags hardcoded sleeps and unmocked external HTTP calls in test files while ignoring localhost', () => {
    const files: PullRequestDiffFile[] = [
      {
        filename: 'tests/payment.test.ts',
        status: 'modified',
        additions: 6,
        deletions: 0,
        patch: `@@ -1,0 +1,6 @@
+await page.waitForTimeout(3000);
+await fetch("https://api.stripe.com/v1/charges");
+await fetch("http://localhost:3000/health");
+// time.sleep(10) in comment should be ignored
+nock("https://api.stripe.com").get("/v1/charges").reply(200);
+setTimeout(() => {}, 100);`,
      },
    ];

    const result = scanPullRequestDiff(files, {
      maxFixtureKb: 100,
      maxTestToSrcRatio: 5,
      minTestLinesForRatio: 150,
    });

    const ruleIds = result.findings.map((f) => f.ruleId);
    expect(ruleIds).toContain('hardcoded-sleep');
    expect(ruleIds).toContain('unmocked-network');
    expect(result.findings).toHaveLength(2);
    expect(result.findings[0].line).toBe(1);
    expect(result.findings[1].line).toBe(2);
  });

  it('ignores zero-delay yield calls like asyncio.sleep(0) while still flagging non-zero sleeps', () => {
    const files: PullRequestDiffFile[] = [
      {
        filename: 'tests/test_async_worker.py',
        status: 'modified',
        additions: 6,
        deletions: 0,
        patch: `@@ -1,0 +1,6 @@
+await asyncio.sleep(0)
+await asyncio.sleep(0.0)
+time.sleep(0)
+await asyncio.sleep(0.5)
+time.sleep(1)
+Thread.sleep(0L)`,
      },
    ];

    const result = scanPullRequestDiff(files, {
      maxFixtureKb: 100,
      maxTestToSrcRatio: 5,
      minTestLinesForRatio: 150,
    });

    expect(result.findings.map((f) => [f.ruleId, f.line])).toEqual([
      ['hardcoded-sleep', 4],
      ['hardcoded-sleep', 5],
    ]);
  });

  it('excludes fixture/snapshot lines from addedTestLines while flagging oversized fixtures and duplicate test blocks', () => {
    const files: PullRequestDiffFile[] = [
      {
        filename: 'src/math.ts',
        status: 'modified',
        additions: 10,
        deletions: 0,
      },
      {
        filename: 'tests/__snapshots__/dashboard.snap',
        status: 'added',
        additions: 500,
        deletions: 0,
        sizeBytes: 180 * 1024, // 180 KB > 100 KB
      },
      {
        filename: 'tests/fixtures/payload.json',
        status: 'added',
        additions: 300,
        deletions: 0,
        sizeBytes: 20 * 1024, // small fixture, should NOT inflate test line count
      },
      {
        filename: 'tests/math.test.ts',
        status: 'added',
        additions: 180,
        deletions: 0,
        patch: `@@ -0,0 +1,14 @@
+it("adds positive numbers case 1", () => {
+  const input = { a: 1, b: 2 };
+  const service = createMathService({ precision: 2 });
+  const output = service.add(input.a, input.b);
+  expect(output).toBe(3);
+});
+it("adds positive numbers case 2", () => {
+  const input = { a: 10, b: 20 };
+  const service = createMathService({ precision: 2 });
+  const output = service.add(input.a, input.b);
+  expect(output).toBe(30);
+});`,
      },
    ];

    const result = scanPullRequestDiff(files, {
      maxFixtureKb: 100,
      maxTestToSrcRatio: 5,
      minTestLinesForRatio: 150,
    });

    // Fixture/snapshot files must NOT inflate testFilesChanged or addedTestLines
    expect(result.testFilesChanged).toBe(1);
    expect(result.addedTestLines).toBe(180);

    const ruleIds = new Set(result.findings.map((f) => f.ruleId));
    expect(ruleIds.has('oversized-fixture')).toBe(true);
    expect(ruleIds.has('duplicate-test-block')).toBe(true);
    expect(ruleIds.has('test-to-source-ratio')).toBe(true);
  });

  it('parses raw git unified diffs including ++i lines for local CLI scanning', () => {
    const raw = `diff --git a/tests/test_worker.py b/tests/test_worker.py
new file mode 100644
index 0000000..1234567
--- /dev/null
+++ b/tests/test_worker.py
@@ -0,0 +1,4 @@
+import time
+++counter
+def test_retry():
+    time.sleep(2)
`;
    const parsed = parseRawUnifiedDiff(raw);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].filename).toBe('tests/test_worker.py');
    expect(parsed[0].additions).toBe(4);

    const scan = scanPullRequestDiff(parsed, {
      maxFixtureKb: 100,
      maxTestToSrcRatio: 5,
      minTestLinesForRatio: 150,
    });
    expect(scan.findings).toHaveLength(1);
    expect(scan.findings[0].ruleId).toBe('hardcoded-sleep');
  });
});

describe('JavaScript regex literals', () => {
  it('keeps real sleeps after regexes and ignores code-like regex contents', () => {
    const result = scanPullRequestDiff(
      [{
        filename: 'tests/regex.test.ts',
        status: 'modified',
        additions: 3,
        deletions: 0,
        patch: String.raw`@@ -0,0 +1,3 @@
+const re = /['"]/; await page.waitForTimeout(1000);
+const path = /* quoted path */ /a\/[/'"]/gi; await page.waitForTimeout(2000);
+function pattern() { return /page.waitForTimeout(3000)/; }`,
      }],
      { maxFixtureKb: 100, maxTestToSrcRatio: 5, minTestLinesForRatio: 150 }
    );
    expect(result.findings.map((f) => [f.ruleId, f.line])).toEqual([
      ['hardcoded-sleep', 1],
      ['hardcoded-sleep', 2],
    ]);
  });

  it.each(['tsx', 'jsx'])('detects sleeps after JSX prose in %s without treating strings or prose as code', (ext) => {
    const content = [
      "render(<p>Don't panic</p>); await page.waitForTimeout(1000);",
      "render(<span title='hello'>user's time.sleep(5)</span>);",
      "expect(x).toBe('time.sleep(5)');",
      "render(<p>{page.waitForTimeout(1000)}</p>);",
    ];
    const result = scanPullRequestDiff(
      [{
        filename: `tests/widget.test.${ext}`, status: 'modified', additions: content.length,
        deletions: 0, patch: '@@ -0,0 +1,4 @@\n' + content.map((line) => '+' + line).join('\n'),
      }],
      { maxFixtureKb: 100, maxTestToSrcRatio: 5, minTestLinesForRatio: 150 }
    );
    expect(result.findings.map((f) => [f.ruleId, f.line])).toEqual([
      ['hardcoded-sleep', 1],
      ['hardcoded-sleep', 4],
    ]);
  });

  it('keeps normal non-JSX string masking unchanged', () => {
    const code = "const example = '<p>time.sleep(5)</p>'; await page.waitForTimeout(1000);";
    for (const file of ['test.ts', 'test.js', 'test.py']) {
      const [masked] = maskStringsAndComments([{ lineNumber: 1, content: code }], file);
      expect(masked).not.toContain('time.sleep');
      expect(masked).toContain('page.waitForTimeout(1000)');
      expect(masked).toHaveLength(code.length);
    }
  });

  it('keeps division operators and masks strings on the same line', () => {
    const code = 'const ratio = a / b / c; const x = a! / b / c; const text = "page.waitForTimeout(1000)";';
    const [masked] = maskStringsAndComments([{ lineNumber: 1, content: code }], 'test.ts');
    expect(masked).toContain('a / b / c');
    expect(masked).toContain('a! / b / c');
    expect(masked).not.toContain('waitForTimeout');
    expect(masked).toHaveLength(code.length);
  });
});

describe('assertionless tests and workflow integration', () => {
  it('flags added test blocks that have no assertions while allowing real assertions and smoke tests', () => {
    const files: PullRequestDiffFile[] = [
      {
        filename: 'tests/ai_fluff.test.ts',
        status: 'added',
        additions: 20,
        deletions: 0,
        patch: `@@ -0,0 +1,20 @@
+it("processes order without checking result", () => {
+  const cart = createCart();
+  cart.addItem("sku-1", 2);
+  const total = cart.checkout();
+  console.log(total);
+});
+it("smoke renders widget", () => {
+  const cart = createCart();
+  cart.addItem("sku-1", 1);
+  cart.checkout();
+});
+it("verifies order total", () => {
+  const cart = createCart();
+  cart.addItem("sku-1", 2);
+  const total = cart.checkout();
+  expect(total).toBe(20);
+});`,
      },
    ];

    const result = scanPullRequestDiff(files, {
      maxFixtureKb: 100,
      maxTestToSrcRatio: 5,
      minTestLinesForRatio: 150,
    });

    expect(result.findings).toHaveLength(1);
    expect(result.findings[0].ruleId).toBe('assertionless-test');
    expect(result.findings[0].severity).toBe('medium');
    expect(result.findings[0].line).toBe(1);
  });

  it('scans workflow YAML diffs by default and allows disabling via enableWorkflowScan', () => {
    const files: PullRequestDiffFile[] = [
      {
        filename: '.github/workflows/ci.yml',
        status: 'modified',
        additions: 1,
        deletions: 1,
        patch: `@@ -10,3 +10,3 @@
   test:
-    runs-on: ubuntu-latest
+    runs-on: macos-latest`,
      },
    ];

    const enabled = scanPullRequestDiff(files, {
      maxFixtureKb: 100,
      maxTestToSrcRatio: 5,
      minTestLinesForRatio: 150,
    });
    expect(enabled.findings.map((f) => f.ruleId)).toEqual(['workflow-expensive-runner']);

    const disabled = scanPullRequestDiff(files, {
      maxFixtureKb: 100,
      maxTestToSrcRatio: 5,
      minTestLinesForRatio: 150,
      enableWorkflowScan: false,
    });
    expect(disabled.findings).toHaveLength(0);
  });
});
