import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  expandBraces,
  parseJestOrVitestJson,
  parseJunitXml,
  parseTestReports,
  resolveReportFiles,
  splitReportPaths,
  staticGlobPrefix,
} from '../src/testReportParser';

describe('testReportParser', () => {
  it('splits report path lists without breaking brace expressions', () => {
    expect(splitReportPaths('reports/*.{xml,json}, coverage/vitest.json\njunit.xml')).toEqual([
      'reports/*.{xml,json}',
      'coverage/vitest.json',
      'junit.xml',
    ]);
  });

  it('expands brace globs properly', () => {
    expect(expandBraces('reports/*.{xml,json}')).toEqual(['reports/*.xml', 'reports/*.json']);
    expect(expandBraces('{a,b}/{x,y}.xml')).toEqual([
      'a/x.xml',
      'a/y.xml',
      'b/x.xml',
      'b/y.xml',
    ]);
  });

  it('parses JUnit XML including nested suites, failures, and skipped cases', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<testsuites name="root">
  <testsuite name="pytest" tests="3" failures="1" skipped="1">
    <testcase classname="tests.test_api" name="test_fast" time="0.120" />
    <testcase classname="tests.test_api" name="test_slow_query" time="3.450">
      <failure message="timeout">AssertionError</failure>
    </testcase>
    <testcase classname="tests.test_api" name="test_skipped" time="0.000">
      <skipped />
    </testcase>
  </testsuite>
</testsuites>`;

    const cases = parseJunitXml(xml);
    expect(cases).toHaveLength(3);
    expect(cases[1]).toMatchObject({
      name: 'test_slow_query',
      suite: 'tests.test_api',
      durationMs: 3450,
      status: 'failed',
    });
    expect(cases[2].status).toBe('skipped');
  });

  it('parses Jest / Vitest JSON reports', () => {
    const json = JSON.stringify({
      testResults: [
        {
          name: 'src/auth.test.ts',
          assertionResults: [
            {
              title: 'validates token quickly',
              ancestorTitles: ['AuthService'],
              duration: 12,
              status: 'passed',
            },
            {
              title: 'waits for slow timeout',
              ancestorTitles: ['AuthService'],
              duration: 2800,
              status: 'passed',
            },
          ],
        },
      ],
    });

    const cases = parseJestOrVitestJson(json);
    expect(cases).toHaveLength(2);
    expect(cases[1].durationMs).toBe(2800);
    expect(cases[1].suite).toBe('AuthService');
  });

  it('resolves brace globs (*.{xml,json}) and summarizes slowest tests across multiple files', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ci-bloat-guard-reports-'));
    try {
      writeFileSync(
        join(dir, 'junit-backend.xml'),
        `<testsuite name="backend"><testcase name="heavy_db_migration" time="4.2"/></testsuite>`
      );
      writeFileSync(
        join(dir, 'vitest.json'),
        JSON.stringify({
          testResults: [
            {
              name: 'ui.test.ts',
              assertionResults: [
                { title: 'renders fast', duration: 25, status: 'passed' },
                { title: 'renders huge table', duration: 2500, status: 'passed' },
              ],
            },
          ],
        })
      );

      const summary = parseTestReports({
        patterns: ['*.{xml,json}'],
        slowTestThresholdMs: 2000,
        topSlowTests: 2,
        cwd: dir,
      });

      expect(summary).not.toBeNull();
      expect(summary?.filesParsed).toHaveLength(2);
      expect(summary?.totalTests).toBe(3);
      expect(summary?.slowTestsCount).toBe(2);
      expect(summary?.slowestTests[0].name).toBe('heavy_db_migration');
      expect(summary?.slowestTests[1].name).toBe('renders huge table');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('extracts the static directory prefix of glob patterns', () => {
    expect(staticGlobPrefix('reports/**/*.xml')).toBe('reports/');
    expect(staticGlobPrefix('reports/*.{xml,json}')).toBe('reports/');
    expect(staticGlobPrefix('a/b/c-?.xml')).toBe('a/b/');
    expect(staticGlobPrefix('./reports/*.xml')).toBe('reports/');
    expect(staticGlobPrefix('**/*.xml')).toBe('');
    expect(staticGlobPrefix('*.{xml,json}')).toBe('');
    expect(staticGlobPrefix('*.xml')).toBe('');
  });

  it('scopes glob lookup to the static prefix subtree', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ci-bloat-guard-scoped-'));
    try {
      mkdirSync(join(dir, 'reports', 'nested'), { recursive: true });
      mkdirSync(join(dir, 'other'), { recursive: true });
      writeFileSync(join(dir, 'reports', 'a.xml'), '<testsuite/>');
      writeFileSync(join(dir, 'reports', 'nested', 'b.xml'), '<testsuite/>');
      writeFileSync(join(dir, 'reports', 'c.json'), '{}');
      writeFileSync(join(dir, 'other', 'd.xml'), '<testsuite/>');

      expect(resolveReportFiles(['reports/**/*.xml'], dir)).toEqual([
        join(dir, 'reports', 'a.xml'),
        join(dir, 'reports', 'nested', 'b.xml'),
      ]);
      expect(resolveReportFiles(['reports/*.{xml,json}'], dir)).toEqual([
        join(dir, 'reports', 'a.xml'),
        join(dir, 'reports', 'c.json'),
      ]);
      // A nonexistent prefix directory resolves to nothing, without throwing.
      expect(resolveReportFiles(['missing/**/*.xml'], dir)).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('keeps leading-wildcard patterns working across the whole tree', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ci-bloat-guard-wildcard-'));
    try {
      mkdirSync(join(dir, 'reports'), { recursive: true });
      writeFileSync(join(dir, 'top.xml'), '<testsuite/>');
      writeFileSync(join(dir, 'reports', 'nested.xml'), '<testsuite/>');
      writeFileSync(join(dir, 'reports', 'nested.json'), '{}');

      expect(resolveReportFiles(['**/*.xml'], dir)).toEqual([
        join(dir, 'reports', 'nested.xml'),
        join(dir, 'top.xml'),
      ]);
      expect(resolveReportFiles(['*.{xml,json}'], dir)).toEqual([join(dir, 'top.xml')]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('native JSON reporters', () => {
  function parse(pattern: string) {
    return parseTestReports({
      patterns: [pattern],
      cwd: join(process.cwd(), 'tests', 'fixtures'),
      slowTestThresholdMs: 500,
      topSlowTests: 10,
    });
  }

  it('keeps a compact Jest report with a test named Action on the Jest path', () => {
    expect(parse('compact-jest.json')?.slowestTests[0]).toMatchObject({ name: 'Action', durationMs: 12 });
  });

  it('counts only terminal Go test events, converting elapsed seconds to milliseconds', () => {
    expect(parse('go.jsonl')).toMatchObject({
      totalTests: 3, totalDurationMs: 1623, failedTests: 1, skippedTests: 1,
      slowestTests: [
        { suite: 'example/server', name: 'TestLookup', durationMs: 1500, status: 'failed' },
        { suite: 'example/server', name: 'TestPing', durationMs: 123, status: 'passed' },
        { suite: 'example/server', name: 'TestSlow', durationMs: 0, status: 'skipped' },
      ],
    });
  });

  it('honors Playwright outcomes and includes time spent on retries', () => {
    expect(parse('playwright.json')).toMatchObject({
      totalTests: 5, totalDurationMs: 1650, failedTests: 2, skippedTests: 1,
      slowestTests: [
        { suite: 'checkout.spec.ts > checkout', file: 'checkout.spec.ts', name: 'refund', durationMs: 1000, status: 'failed' },
        { name: 'submit', durationMs: 500, status: 'passed' },
        { name: 'known bug', durationMs: 100, status: 'passed' },
        { name: 'unexpected pass', durationMs: 50, status: 'failed' },
        { name: 'cancel', durationMs: 0, status: 'skipped' },
      ],
    });
  });

  it('reads CTRF durations, suite hierarchy, file paths and all five outcomes', () => {
    expect(parse('ctrf.json')).toMatchObject({
      totalTests: 5, totalDurationMs: 1101, failedTests: 1, skippedTests: 3,
      slowTestsCount: 1, slowestTests: [
        { name: 'cache miss', file: 'src/cache.test.ts', suite: 'api', status: 'failed', durationMs: 651 },
        { name: 'cache hit', file: 'src/cache.test.ts', suite: 'api > cache', status: 'passed', durationMs: 450 },
        { name: 'slow backend', status: 'skipped' },
        { name: 'pending backend', status: 'skipped' },
        { name: 'inconclusive', status: 'skipped' },
      ],
    });
  });

  it('reads terminal Rust libtest cases, not started events or suite timings', () => {
    expect(parse('libtest.jsonl')).toMatchObject({
      totalTests: 3, totalDurationMs: 725, failedTests: 1, skippedTests: 1,
      slowTestsCount: 1, slowestTests: [
        { name: 'cache::miss', status: 'failed', durationMs: 602 },
        { name: 'cache::hit', status: 'passed', durationMs: 123 },
        { name: 'disabled', status: 'skipped', durationMs: 0 },
      ],
    });
  });
});
