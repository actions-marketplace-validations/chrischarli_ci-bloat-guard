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
