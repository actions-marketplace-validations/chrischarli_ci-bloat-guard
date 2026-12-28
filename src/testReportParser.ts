import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import { XMLParser } from 'fast-xml-parser';
import { TestCaseMetric, TestReportSummary } from './types';

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  allowBooleanAttributes: true,
  parseAttributeValue: false,
  trimValues: true,
});

function toArray<T>(val: T | T[] | undefined | null): T[] {
  if (val === undefined || val === null) {
    return [];
  }
  return Array.isArray(val) ? val : [val];
}

/**
 * Splits a comma/newline-separated list of paths/globs without splitting
 * commas inside brace expressions like `reports/*.{xml,json}`.
 */
export function splitReportPaths(raw: string): string[] {
  const results: string[] = [];
  let current = '';
  let braceDepth = 0;

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === '{') {
      braceDepth += 1;
      current += ch;
    } else if (ch === '}') {
      braceDepth = Math.max(0, braceDepth - 1);
      current += ch;
    } else if (ch === '\n' || ch === '\r' || (ch === ',' && braceDepth === 0)) {
      const trimmed = current.trim();
      if (trimmed) {
        results.push(trimmed);
      }
      current = '';
    } else {
      current += ch;
    }
  }

  const tail = current.trim();
  if (tail) {
    results.push(tail);
  }
  return results;
}

/**
 * Expands glob brace expressions such as `reports/*.{xml,json}` into
 * `['reports/*.xml', 'reports/*.json']`.
 */
export function expandBraces(pattern: string): string[] {
  const start = pattern.indexOf('{');
  if (start === -1) {
    return [pattern];
  }

  let depth = 0;
  let end = -1;
  const options: string[] = [];
  let optionStart = start + 1;

  for (let i = start; i < pattern.length; i += 1) {
    const ch = pattern[i];
    if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        options.push(pattern.slice(optionStart, i));
        end = i;
        break;
      }
    } else if (ch === ',' && depth === 1) {
      options.push(pattern.slice(optionStart, i));
      optionStart = i + 1;
    }
  }

  if (end === -1 || options.length === 0) {
    return [pattern];
  }

  const prefix = pattern.slice(0, start);
  const suffix = pattern.slice(end + 1);
  const expanded: string[] = [];

  for (const opt of options) {
    for (const sub of expandBraces(`${prefix}${opt}${suffix}`)) {
      expanded.push(sub);
    }
  }

  return expanded;
}

function globToRegExp(pattern: string): RegExp {
  const normalized = pattern.replace(/\\/g, '/').replace(/^\.\//, '');
  let regexStr = '^';
  let i = 0;
  while (i < normalized.length) {
    const ch = normalized[i];
    if (ch === '*' && normalized[i + 1] === '*') {
      if (normalized[i + 2] === '/') {
        regexStr += '(?:.*/)?';
        i += 3;
      } else {
        regexStr += '.*';
        i += 2;
      }
    } else if (ch === '*') {
      regexStr += '[^/]*';
      i += 1;
    } else if (ch === '?') {
      regexStr += '[^/]';
      i += 1;
    } else if (/[.+^${}()|[\]\\]/.test(ch)) {
      regexStr += `\\${ch}`;
      i += 1;
    } else {
      regexStr += ch;
      i += 1;
    }
  }
  regexStr += '$';
  return new RegExp(regexStr);
}

const IGNORED_DIRS = new Set(['node_modules', '.git', 'dist']);

// Returns the static directory prefix of a glob pattern: the leading
// directory segments before the first glob metacharacter (`*`, `?`, `{`).
// For example `reports/**/*.xml` -> `reports/`, while leading-wildcard
// patterns such as `**/*.xml` or `*.{xml,json}` return `''`.
export function staticGlobPrefix(pattern: string): string {
  const normalized = pattern.replace(/\\/g, '/').replace(/^\.\//, '');
  const firstMeta = normalized.search(/[*?{]/);
  const staticPart = firstMeta === -1 ? normalized : normalized.slice(0, firstMeta);
  const lastSlash = staticPart.lastIndexOf('/');
  return lastSlash === -1 ? '' : staticPart.slice(0, lastSlash + 1);
}

function walkFiles(dir: string, ignoreDirs = IGNORED_DIRS): string[] {
  const results: string[] = [];
  if (!existsSync(dir) || !statSync(dir).isDirectory()) {
    return results;
  }
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (ignoreDirs.has(entry.name)) {
        continue;
      }
      results.push(...walkFiles(join(dir, entry.name), ignoreDirs));
    } else if (entry.isFile()) {
      results.push(join(dir, entry.name));
    }
  }
  return results;
}

export function resolveReportFiles(patterns: string[], cwd: string = process.cwd()): string[] {
  const resolved = new Set<string>();
  const walkCache = new Map<string, string[]>();

  for (const rawPattern of patterns) {
    const trimmed = rawPattern.trim();
    if (!trimmed) {
      continue;
    }

    for (const pattern of expandBraces(trimmed)) {
      const hasGlob = /[*?]/.test(pattern);
      if (!hasGlob) {
        const fullPath = resolve(cwd, pattern);
        if (existsSync(fullPath) && statSync(fullPath).isFile()) {
          resolved.add(fullPath);
        }
        continue;
      }

      // Scope traversal to the pattern's static directory prefix when it
      // has one (e.g. `reports/` for `reports/**/*.xml`); only
      // leading-wildcard patterns fall back to walking the whole cwd.
      const prefix = staticGlobPrefix(pattern);
      const prefixSegments = prefix.split('/').filter(Boolean);
      if (prefixSegments.some((segment) => IGNORED_DIRS.has(segment))) {
        continue;
      }
      const walkRoot = prefix ? resolve(cwd, prefix) : cwd;

      let files = walkCache.get(walkRoot);
      if (!files) {
        files = walkFiles(walkRoot);
        walkCache.set(walkRoot, files);
      }

      const regex = globToRegExp(pattern);
      for (const filePath of files) {
        const rel = relative(cwd, filePath).replace(/\\/g, '/');
        if (regex.test(rel)) {
          resolved.add(filePath);
        }
      }
    }
  }

  return Array.from(resolved).sort();
}

export function parseJunitXml(xmlContent: string): TestCaseMetric[] {
  const parsed = xmlParser.parse(xmlContent) as Record<string, unknown>;
  const cases: TestCaseMetric[] = [];

  function extractSuite(suiteNode: Record<string, unknown>, parentSuiteName = ''): void {
    const suiteName =
      String(suiteNode['@_name'] ?? parentSuiteName ?? 'default-suite').trim() || 'default-suite';
    const suiteFile = suiteNode['@_file'] ? String(suiteNode['@_file']) : undefined;

    for (const tc of toArray(
      suiteNode.testcase as Record<string, unknown> | Record<string, unknown>[]
    )) {
      if (!tc || typeof tc !== 'object') {
        continue;
      }
      const name = String(tc['@_name'] ?? 'unnamed test').trim();
      const className = tc['@_classname'] ? String(tc['@_classname']) : suiteName;
      const file = tc['@_file'] ? String(tc['@_file']) : suiteFile;
      const timeSec = Number.parseFloat(String(tc['@_time'] ?? '0'));
      const durationMs =
        Number.isFinite(timeSec) && timeSec >= 0 ? Math.round(timeSec * 1000) : 0;

      let status: 'passed' | 'failed' | 'skipped' = 'passed';
      if ('failure' in tc || 'error' in tc) {
        status = 'failed';
      } else if ('skipped' in tc) {
        status = 'skipped';
      }

      cases.push({
        name,
        suite: className,
        file,
        durationMs,
        status,
      });
    }

    for (const nested of toArray(
      suiteNode.testsuite as Record<string, unknown> | Record<string, unknown>[]
    )) {
      if (nested && typeof nested === 'object') {
        extractSuite(nested, suiteName);
      }
    }
  }

  if (parsed.testsuites && typeof parsed.testsuites === 'object') {
    const root = parsed.testsuites as Record<string, unknown>;
    for (const suite of toArray(
      root.testsuite as Record<string, unknown> | Record<string, unknown>[]
    )) {
      if (suite && typeof suite === 'object') {
        extractSuite(suite);
      }
    }
  } else if (parsed.testsuite && typeof parsed.testsuite === 'object') {
    extractSuite(parsed.testsuite as Record<string, unknown>);
  }

  return cases;
}

export function parseJestOrVitestJson(jsonContent: string): TestCaseMetric[] {
  return jestCases(JSON.parse(jsonContent));
}

function jestCases(parsed: {
  testResults?: Array<{
    name?: string;
    assertionResults?: Array<{
      title?: string;
      fullName?: string;
      ancestorTitles?: string[];
      duration?: number | null;
      status?: string;
    }>;
  }>;
}): TestCaseMetric[] {
  const cases: TestCaseMetric[] = [];
  for (const fileResult of parsed.testResults ?? []) {
    const fileName = fileResult.name ?? 'unknown-file';
    for (const assertion of fileResult.assertionResults ?? []) {
      const ancestors = assertion.ancestorTitles ?? [];
      const suite = ancestors.length > 0 ? ancestors.join(' > ') : fileName;
      const name = assertion.title || assertion.fullName || 'unnamed test';
      const rawDuration = assertion.duration ?? 0;
      const durationMs =
        typeof rawDuration === 'number' && Number.isFinite(rawDuration) && rawDuration >= 0
          ? Math.round(rawDuration)
          : 0;

      let status: 'passed' | 'failed' | 'skipped' = 'passed';
      if (assertion.status === 'failed') {
        status = 'failed';
      } else if (
        assertion.status === 'pending' ||
        assertion.status === 'skipped' ||
        assertion.status === 'todo'
      ) {
        status = 'skipped';
      }

      cases.push({
        name,
        suite,
        file: fileName,
        durationMs,
        status,
      });
    }
  }

  return cases;
}

interface PlaywrightSuite {
  title?: string;
  file?: string;
  suites?: PlaywrightSuite[];
  specs?: Array<{
    title: string;
    file?: string;
    tests: Array<{
      status?: 'expected' | 'unexpected' | 'flaky' | 'skipped';
      results: Array<{ status: string; duration: number }>;
    }>;
  }>;
}

function playwrightCases(suites: PlaywrightSuite[]): TestCaseMetric[] {
  const cases: TestCaseMetric[] = [];
  function visit(node: PlaywrightSuite, parents: string[], parentFile?: string): void {
    const titles = node.title ? [...parents, node.title] : parents;
    const file = node.file ?? parentFile;
    for (const spec of node.specs ?? []) {
      for (const test of spec.tests) {
        const last = test.results.at(-1);
        if (!last && test.status !== 'skipped') continue;
        // Retries consume runner time even when the final attempt succeeds.
        const durationMs = test.results.reduce((sum, result) =>
          sum + (Number.isFinite(result.duration) && result.duration > 0 ? result.duration : 0), 0);
        // Playwright treats an expected failure as a successful outcome.
        const outcome = test.status ?? last?.status;
        const passed = outcome === 'expected' || outcome === 'flaky' || outcome === 'passed';
        cases.push({
          name: spec.title,
          suite: titles.join(' > ') || spec.file || file || 'unknown-suite',
          file: spec.file ?? file,
          durationMs: Math.round(durationMs),
          status: passed ? 'passed' : outcome === 'skipped' ? 'skipped' : 'failed',
        });
      }
    }
    for (const child of node.suites ?? []) visit(child, titles, file);
  }
  for (const suite of suites) visit(suite, []);
  return cases;
}

interface CtrfTest {
  name: string;
  status: 'passed' | 'failed' | 'skipped' | 'pending' | 'other';
  duration?: number;
  suite?: string | string[];
  filePath?: string;
}

function ctrfCases(tests: CtrfTest[]): TestCaseMetric[] {
  const cases: TestCaseMetric[] = [];
  for (const test of tests) {
    if (!test || typeof test.name !== 'string' || !test.name ||
        !['passed', 'failed', 'skipped', 'pending', 'other'].includes(test.status)) continue;
    const file = typeof test.filePath === 'string' ? test.filePath : undefined;
    const suite = Array.isArray(test.suite) ? test.suite.join(' > ') : test.suite;
    cases.push({
      name: test.name,
      suite: (typeof suite === 'string' && suite) || file || 'unknown-suite',
      file,
      durationMs: typeof test.duration === 'number' && Number.isFinite(test.duration) && test.duration >= 0
        ? Math.round(test.duration) : 0,
      // The leaderboard has no separate pending or indeterminate outcome.
      status: test.status === 'passed' || test.status === 'failed' ? test.status : 'skipped',
    });
  }
  return cases;
}

function rustCases(lines: string[]): TestCaseMetric[] {
  const cases: TestCaseMetric[] = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    const { type, event, name, exec_time: seconds } = JSON.parse(line);
    if (type !== 'test' || typeof name !== 'string' || !name ||
        !['ok', 'failed', 'ignored'].includes(event)) continue;
    const duration = typeof seconds === 'number' ? seconds * 1000 : 0;
    const separator = name.lastIndexOf('::');
    cases.push({
      name,
      suite: separator > 0 ? name.slice(0, separator) : 'libtest',
      durationMs: Number.isFinite(duration) && duration > 0 ? Math.round(duration) : 0,
      status: event === 'ok' ? 'passed' : event === 'failed' ? 'failed' : 'skipped',
    });
  }
  return cases;
}

function parseJsonReport(content: string): TestCaseMetric[] {
  // Go and libtest write one event per line. A pretty-printed report can
  // also end its first line with '}' without that line being a complete event.
  const trimmed = content.trim();
  const newline = trimmed.indexOf('\n');
  const first = newline < 0 ? trimmed : trimmed.slice(0, newline).trimEnd();
  let header;
  if (first.endsWith('}')) {
    try {
      header = JSON.parse(first);
    } catch {
      // Parse the full document below (and surface errors for malformed JSON).
    }
  }
  if (typeof header?.Action === 'string') {
    const cases: TestCaseMetric[] = [];
    for (const line of trimmed.split('\n')) {
      if (!line.trim()) continue;
      const { Action, Package, Test, Elapsed } = JSON.parse(line);
      if (typeof Test !== 'string' || !Test || typeof Package !== 'string' ||
          !['pass', 'fail', 'skip'].includes(Action)) continue;
      cases.push({
        name: Test,
        suite: Package,
        durationMs: Number.isFinite(Elapsed) && Elapsed > 0 ? Math.round(Elapsed * 1000) : 0,
        status: Action === 'pass' ? 'passed' : Action === 'skip' ? 'skipped' : 'failed',
      });
    }
    return cases;
  }

  if ((header?.type === 'suite' || header?.type === 'test') && typeof header.event === 'string') {
    return rustCases(trimmed.split('\n'));
  }

  const report = newline < 0 && header ? header : JSON.parse(content);
  if (report.testResults) return jestCases(report);
  if (Array.isArray(report.suites)) return playwrightCases(report.suites);
  if (Array.isArray(report.results?.tests)) return ctrfCases(report.results.tests);
  return [];
}

export function parseTestReports(options: {
  patterns: string[];
  slowTestThresholdMs: number;
  topSlowTests: number;
  cwd?: string;
}): TestReportSummary | null {
  const files = resolveReportFiles(options.patterns, options.cwd);
  if (files.length === 0) {
    return null;
  }

  const allCases: TestCaseMetric[] = [];
  const parsedFiles: string[] = [];
  const baseCwd = options.cwd ?? process.cwd();

  for (const filePath of files) {
    const content = readFileSync(filePath, 'utf8');
    const ext = extname(filePath).toLowerCase();
    let parsed: TestCaseMetric[] = [];

    if (ext === '.xml' || content.trimStart().startsWith('<')) {
      parsed = parseJunitXml(content);
    } else if (ext === '.json' || content.trimStart().startsWith('{')) {
      parsed = parseJsonReport(content);
    }

    if (parsed.length > 0) {
      allCases.push(...parsed);
      parsedFiles.push(relative(baseCwd, filePath).replace(/\\/g, '/'));
    }
  }

  if (parsedFiles.length === 0) {
    return null;
  }

  const totalTests = allCases.length;
  const failedTests = allCases.filter((c) => c.status === 'failed').length;
  const skippedTests = allCases.filter((c) => c.status === 'skipped').length;
  const totalDurationMs = allCases.reduce((sum, c) => sum + c.durationMs, 0);
  const slowTestsCount = allCases.filter(
    (c) => c.durationMs >= options.slowTestThresholdMs
  ).length;

  const sorted = [...allCases].sort((a, b) => b.durationMs - a.durationMs);
  const slowestTests = sorted.slice(0, Math.max(1, options.topSlowTests));

  return {
    filesParsed: parsedFiles,
    totalTests,
    failedTests,
    skippedTests,
    totalDurationMs,
    slowTestsCount,
    slowTestThresholdMs: options.slowTestThresholdMs,
    slowestTests,
  };
}
