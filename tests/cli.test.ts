import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { runCli } from '../src/cli';

describe('local CLI', () => {
  it('scans custom untracked test paths supplied on the CLI', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ci-bloat-guard-pattern-'));
    try {
      execFileSync('git', ['init', '-b', 'main'], { cwd: dir, stdio: 'ignore' });
      mkdirSync(join(dir, 'qa'), { recursive: true });
      writeFileSync(join(dir, 'qa', 'check.ts'), 'await page.waitForTimeout(2000);\n');
      const before = runCli(['--json'], dir);
      expect(before.report?.bloat?.testFilesChanged).toBe(0);
      const after = runCli(['--test-file-patterns', 'qa/**/*.ts', '--json'], dir);
      expect(after.report?.bloat?.testFilesChanged).toBe(1);
      expect(after.report?.bloat?.findings.map((f) => f.ruleId)).toContain('hardcoded-sleep');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });


  it('scans untracked test files, oversized fixtures, and brace-glob test reports', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ci-bloat-guard-cli-'));
    try {
      execFileSync('git', ['init', '-b', 'main'], { cwd: dir, stdio: 'ignore' });
      execFileSync('git', ['config', 'user.name', 'Test'], { cwd: dir, stdio: 'ignore' });
      execFileSync('git', ['config', 'user.email', 'test@example.com'], {
        cwd: dir,
        stdio: 'ignore',
      });

      writeFileSync(join(dir, 'README.md'), '# demo\n');
      execFileSync('git', ['add', 'README.md'], { cwd: dir, stdio: 'ignore' });
      execFileSync('git', ['commit', '-m', 'init'], { cwd: dir, stdio: 'ignore' });

      // Create an UNTRACKED test file with hardcoded sleep
      mkdirSync(join(dir, 'tests', '__snapshots__'), { recursive: true });
      writeFileSync(
        join(dir, 'tests', 'ai_generated.test.ts'),
        'it("sleeps", async () => {\n  await page.waitForTimeout(2000);\n});\n'
      );

      // Create an UNTRACKED oversized snapshot (> 5 KB limit for this test)
      writeFileSync(join(dir, 'tests', '__snapshots__', 'big.snap'), 'x'.repeat(10 * 1024));

      // Create a JUnit report matched via brace glob
      mkdirSync(join(dir, 'reports'), { recursive: true });
      writeFileSync(
        join(dir, 'reports', 'junit.xml'),
        '<testsuite name="s"><testcase name="slow_case" time="3.1"/></testsuite>'
      );

      const res = runCli(
        [
          '--base',
          'HEAD',
          '--reports',
          'reports/*.{xml,json}',
          '--slow-ms',
          '2000',
          '--max-fixture-kb',
          '5',
          '--max-bloat-findings',
          '0',
          '--json',
        ],
        dir
      );

      expect(res.exitCode).toBe(1);
      expect(res.report?.bloat?.addedTestLines).toBe(3);
      expect(res.report?.tests?.slowTestsCount).toBe(1);
      const rules = new Set(res.report?.bloat?.findings.map((f) => f.ruleId));
      expect(rules.has('hardcoded-sleep')).toBe(true);
      expect(rules.has('oversized-fixture')).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('supports ignore paths and disabled rules for untracked files', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ci-bloat-guard-ignore-'));
    try {
      execFileSync('git', ['init', '-b', 'main'], { cwd: dir, stdio: 'ignore' });
      mkdirSync(join(dir, 'tests', 'legacy'), { recursive: true });
      writeFileSync(join(dir, 'tests', 'legacy', 'a.test.ts'), 'await fetch("https://api.stripe.com/v1/charges");\n');
      writeFileSync(join(dir, 'tests', 'b.test.ts'), 'await page.waitForTimeout(1000); await fetch("https://api.stripe.com/v1/charges");\n');
      const res = runCli(['--ignore-paths', 'tests/legacy/**', '--disabled-rules', 'hardcoded-sleep,typo', '--json'], dir);
      expect(res.report?.bloat?.addedTestLines).toBe(1);
      expect(res.report?.bloat?.findings.map((finding) => finding.ruleId)).toEqual(['unmocked-network']);
      expect(res.report?.ci.notes).toContain('Unknown disabled rule ID: typo');
      expect(() => JSON.parse(res.output)).not.toThrow();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('warns when --reports pattern matches zero readable files', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ci-bloat-guard-cli-zero-'));
    try {
      const res = runCli(['--reports', 'nonexistent/*.xml', '--json'], dir);
      expect(res.exitCode).toBe(0);
      expect(res.report?.tests).toBeNull();
      expect(res.report?.ci.notes.some((n) => n.includes('matched 0 readable test report'))).toBe(
        true
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('prints help text with exit code 0', () => {
    const res = runCli(['--help']);
    expect(res.exitCode).toBe(0);
    expect(res.output).toContain('ci-bloat-guard (local CLI)');
  });

  it('scans untracked workflow YAML files and supports --no-workflow-scan', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ci-bloat-guard-cli-wf-'));
    try {
      execFileSync('git', ['init', '-b', 'main'], { cwd: dir, stdio: 'ignore' });
      execFileSync('git', ['config', 'user.name', 'Test'], { cwd: dir, stdio: 'ignore' });
      execFileSync('git', ['config', 'user.email', 'test@example.com'], {
        cwd: dir,
        stdio: 'ignore',
      });
      writeFileSync(join(dir, 'README.md'), '# demo\n');
      execFileSync('git', ['add', 'README.md'], { cwd: dir, stdio: 'ignore' });
      execFileSync('git', ['commit', '-m', 'init'], { cwd: dir, stdio: 'ignore' });

      mkdirSync(join(dir, '.github', 'workflows'), { recursive: true });
      writeFileSync(
        join(dir, '.github', 'workflows', 'ci.yml'),
        'jobs:\n  build:\n    runs-on: macos-latest\n'
      );

      const enabled = runCli(['--base', 'HEAD', '--max-bloat-findings', '0', '--json'], dir);
      expect(enabled.exitCode).toBe(1);
      expect(enabled.report?.bloat?.findings.map((f) => f.ruleId)).toContain(
        'workflow-expensive-runner'
      );

      const disabled = runCli(['--base', 'HEAD', '--no-workflow-scan', '--json'], dir);
      expect(disabled.exitCode).toBe(0);
      expect(disabled.report?.bloat?.findings).toHaveLength(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
