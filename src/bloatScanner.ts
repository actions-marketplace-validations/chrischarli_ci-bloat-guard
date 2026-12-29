import { existsSync, statSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { BloatFinding, BloatRuleId, BloatScanResult, PullRequestDiffFile } from './types';
import { expandBraces, globToRegExp } from './pathGlobs';
import { isWorkflowFile, scanWorkflowFile } from './workflowScanner';

export interface AddedDiffLine {
  lineNumber: number;
  content: string;
}

export interface BloatScanOptions {
  maxFixtureKb: number;
  maxTestToSrcRatio: number;
  minTestLinesForRatio: number;
  cwd?: string;
  enableTestScan?: boolean;
  enableWorkflowScan?: boolean;
  runnerRates?: Record<string, number>;
  testFilePatterns?: string[];
  ignorePaths?: string[];
  disabledRules?: string[];
  warn?: (message: string) => void;
}

const KNOWN_RULES: Record<BloatRuleId, true> = {
  'hardcoded-sleep': true,
  'unmocked-network': true,
  'oversized-fixture': true,
  'duplicate-test-block': true,
  'test-to-source-ratio': true,
  'assertionless-test': true,
  'workflow-expensive-runner': true,
  'workflow-matrix-expansion': true,
  'workflow-removed-concurrency': true,
  'workflow-removed-cache': true,
};

const TEST_FILE_PATTERNS = [
  /(^|\/)(__tests__|tests?|specs?|e2e|integration)(\/|$)/i,
  /\.(test|spec)\.[cm]?[jt]sx?$/i,
  /(^|\/)test_[^/]+\.py$/i,
  /_test\.(py|go|rs|rb)$/i,
  /Test\.(java|kt|scala|cs)$/i,
  /Tests\.(cs|swift)$/i,
];

const FIXTURE_EXTENSIONS = new Set([
  '.snap',
  '.json',
  '.csv',
  '.xml',
  '.sql',
  '.har',
  '.txt',
  '.yaml',
  '.yml',
]);

const FIXTURE_PATH_PATTERN = /(^|\/)(__snapshots__|fixtures?|testdata|mocks?|snapshots?)(\/|$)|\.snap$/i;

const NON_SOURCE_EXTENSIONS = new Set([
  '.md',
  '.mdx',
  '.txt',
  '.json',
  '.lock',
  '.yaml',
  '.yml',
  '.toml',
  '.svg',
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.ico',
  '.snap',
  '.csv',
]);

const HASH_COMMENT_EXTENSIONS = new Set(['.py', '.rb', '.sh', '.bash', '.zsh', '.pl', '.r']);

const INLINE_IGNORE_REGEX = /ci-bloat-guard-ignore(?!-next-line)\b/i;
const NEXT_LINE_IGNORE_REGEX = /ci-bloat-guard-ignore-next-line\b/i;

const SLEEP_PATTERNS: Array<{ regex: RegExp; label: string; argGroup?: number }> = [
  { regex: /\btime\.sleep\s*\(([^)]*)\)/, label: 'time.sleep()', argGroup: 1 },
  { regex: /\basyncio\.sleep\s*\(([^)]*)\)/, label: 'asyncio.sleep()', argGroup: 1 },
  { regex: /\bThread\.sleep\s*\(([^)]*)\)/, label: 'Thread.sleep()', argGroup: 1 },
  { regex: /\btime\.Sleep\s*\(([^)]*)\)/, label: 'time.Sleep()', argGroup: 1 },
  { regex: /\bpage\.waitForTimeout\s*\(([^)]*)\)/, label: 'page.waitForTimeout()', argGroup: 1 },
  { regex: /\bcy\.wait\s*\(\s*(\d+)\s*\)/, label: 'cy.wait(<ms>)', argGroup: 1 },
  {
    regex: /\bsetTimeout\s*\([\s\S]*,\s*(\d{3,})\s*\)/,
    label: 'setTimeout(..., >=500ms)',
  },
];

const ZERO_DELAY_LITERAL_REGEX = /^\s*0+(?:\.0+)?[lLfF]?\s*$/;

const NETWORK_CALL_REGEX =
  /\b(?:fetch|axios\.(?:get|post|put|patch|delete|request)|requests\.(?:get|post|put|patch|delete|request)|httpx\.(?:get|post|put|patch|delete|request)|http\.(?:Get|Post|Head)|urllib\.request\.urlopen)\s*\(\s*[`'"]https?:\/\/([^`'"\s/]+)/g;

const LOCAL_OR_MOCK_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
  '::1',
  'example.com',
  'example.org',
  'test.local',
]);

const MOCK_CONTEXT_HINT = /\b(mock|stub|nock|msw|intercept|responses\.add|httpretty|wiremock|vi\.fn|jest\.fn|fake)\b/i;

export function compilePathGlobs(patterns: string[] = []): RegExp[] {
  return patterns.flatMap(expandBraces).map(globToRegExp);
}

export function isTestFile(filename: string, customPatterns: RegExp[] = []): boolean {
  const normalized = filename.replace(/\\/g, '/');
  return TEST_FILE_PATTERNS.some((p) => p.test(normalized)) ||
    customPatterns.some((p) => p.test(normalized));
}

export function isFixtureOrSnapshotFile(filename: string): boolean {
  const normalized = filename.replace(/\\/g, '/');
  const ext = extname(normalized).toLowerCase();
  return FIXTURE_EXTENSIONS.has(ext) && FIXTURE_PATH_PATTERN.test(normalized);
}

export function isSourceCodeFile(filename: string): boolean {
  const normalized = filename.replace(/\\/g, '/');
  if (isTestFile(normalized) || isFixtureOrSnapshotFile(normalized)) {
    return false;
  }
  if (normalized.startsWith('.github/') || normalized.startsWith('docs/')) {
    return false;
  }
  const ext = extname(normalized).toLowerCase();
  return ext.length > 0 && !NON_SOURCE_EXTENSIONS.has(ext);
}

export function extractAddedLinesFromPatch(patch: string): AddedDiffLine[] {
  const lines = patch.split(/\r?\n/);
  const added: AddedDiffLine[] = [];
  let currentNewLine = 0;
  let inHunk = false;

  for (const line of lines) {
    const hunkMatch = line.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    if (hunkMatch) {
      currentNewLine = Number.parseInt(hunkMatch[1], 10);
      inHunk = true;
      continue;
    }

    if (!inHunk) {
      continue;
    }

    if (line.startsWith('+')) {
      added.push({
        lineNumber: currentNewLine,
        content: line.slice(1),
      });
      currentNewLine += 1;
    } else if (line.startsWith('-')) {
      // Deletion does not advance new file line number
    } else if (line.startsWith('\\')) {
      // "\ No newline at end of file" marker does not advance line count
    } else if (currentNewLine > 0) {
      currentNewLine += 1;
    }
  }

  return added;
}

// Only treat a slash as a regex where an expression can start. A diff
// can begin mid-expression, so leave ambiguous or incomplete literals alone.
function regexEnd(line: string, start: number, prev: number): number {
  if (prev > 0 && line[prev] === '!' && /[\w$)\]]/.test(line[prev - 1])) return -1;
  if (prev >= 0 && !'=([{,:;!?&|>'.includes(line[prev])) {
    let first = prev;
    while (first >= 0 && /[\w$]/.test(line[first])) first -= 1;
    if (!['return', 'throw', 'case', 'yield'].includes(line.slice(first + 1, prev + 1))) {
      return -1;
    }
  }

  let inClass = false;
  for (let i = start + 1; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '\\') i += 1;
    else if (ch === '[') inClass = true;
    else if (ch === ']') inClass = false;
    else if (ch === '/' && !inClass) return i + 1;
  }
  return -1;
}

/**
 * Produces a same-length "code-only" string for each added line where all characters
 * inside string literals ('...', "...", `...`, """...""", '''...''') and comments
 * (//, /* ... * /, or # in hash-comment languages) are replaced with spaces.
 * Tracks multiline string/comment state across contiguous added lines.
 */
export function maskStringsAndComments(
  addedLines: AddedDiffLine[],
  filename: string
): string[] {
  const ext = extname(filename).toLowerCase();
  const usesRegexLiterals = /^\.[cm]?[jt]sx?$/.test(ext);
  const usesHashComment = HASH_COMMENT_EXTENSIONS.has(ext);
  const usesJsx = ext === '.jsx' || ext === '.tsx';

  let inBlockComment = false;
  let inBacktick = false;
  let templateBraceStack: number[] = [];
  let tripleQuote: '"""' | "'''" | null = null;
  let prevLineNumber = -1;

  const maskedLines: string[] = [];

  for (const entry of addedLines) {
    // Reset multiline state across non-contiguous diff hunks
    if (prevLineNumber !== -1 && entry.lineNumber !== prevLineNumber + 1) {
      inBlockComment = false;
      inBacktick = false;
      templateBraceStack = [];
      tripleQuote = null;
    }
    prevLineNumber = entry.lineNumber;

    const line = entry.content;
    const out: string[] = new Array<string>(line.length).fill(' ');
    let lastToken = -1;
    let inSingleQuote = false;
    let inDoubleQuote = false;

    let i = 0;
    while (i < line.length) {
      const ch = line[i];
      const next = line[i + 1] ?? '';
      const next3 = line.slice(i, i + 3);

      if (inBlockComment) {
        if (ch === '*' && next === '/') {
          inBlockComment = false;
          i += 2;
        } else {
          i += 1;
        }
        continue;
      }

      if (tripleQuote) {
        if (ch === '\\') {
          i += 2;
        } else if (next3 === tripleQuote) {
          tripleQuote = null;
          i += 3;
        } else {
          i += 1;
        }
        continue;
      }

      if (inBacktick) {
        if (ch === '\\') {
          i += 2;
        } else if (ch === '$' && next === '{') {
          templateBraceStack.push(0);
          inBacktick = false;
          i += 2;
        } else if (ch === '`') {
          inBacktick = false;
          i += 1;
        } else {
          i += 1;
        }
        continue;
      }

      if (inSingleQuote) {
        if (ch === '\\') {
          i += 2;
        } else if (ch === "'") {
          inSingleQuote = false;
          i += 1;
        } else {
          i += 1;
        }
        continue;
      }

      if (inDoubleQuote) {
        if (ch === '\\') {
          i += 2;
        } else if (ch === '"') {
          inDoubleQuote = false;
          i += 1;
        } else {
          i += 1;
        }
        continue;
      }

      // Not currently inside a string or comment
      // Mask simple inline JSX prose as text, not as JavaScript strings.
      // Only match a complete paired tag with no expressions in its text or
      // attributes; leave nested/complex JSX to the existing scanner.
      if (usesJsx && ch === '<') {
        const textNode = line.slice(i).match(/^<([A-Za-z][\w:.-]*)(?:\s+[\w:.-]+(?:\s*=\s*(?:"[^"{}<>]*"|'[^'{}<>]*'))?)*\s*>([^<>{}]+)<\/\1\s*>/);
        if (textNode) {
          i += textNode[0].length;
          lastToken = i - 1;
          continue;
        }
      }
      if (usesHashComment && ch === '#') {
        break; // Rest of line is comment
      }
      if (!usesHashComment && ch === '/' && next === '/') {
        break; // Rest of line is comment
      }
      if (!usesHashComment && ch === '/' && next === '*') {
        inBlockComment = true;
        i += 2;
        continue;
      }
      if (usesRegexLiterals && ch === '/') {
        const end = regexEnd(line, i, lastToken);
        if (end !== -1) {
          lastToken = end - 1;
          i = end;
          continue;
        }
      }
      if (!/\s/.test(ch)) lastToken = i;
      if (usesHashComment && (next3 === '"""' || next3 === "'''")) {
        tripleQuote = next3;
        i += 3;
        continue;
      }
      if (!usesHashComment && templateBraceStack.length > 0) {
        if (ch === '{') {
          templateBraceStack[templateBraceStack.length - 1] += 1;
        } else if (ch === '}') {
          const depth = templateBraceStack[templateBraceStack.length - 1];
          if (depth === 0) {
            templateBraceStack.pop();
            inBacktick = true;
            i += 1;
            continue;
          }
          templateBraceStack[templateBraceStack.length - 1] = depth - 1;
        }
      }
      if (!usesHashComment && ch === '`') {
        inBacktick = true;
        i += 1;
        continue;
      }
      if (ch === "'") {
        inSingleQuote = true;
        i += 1;
        continue;
      }
      if (ch === '"') {
        inDoubleQuote = true;
        i += 1;
        continue;
      }

      out[i] = ch;
      i += 1;
    }

    maskedLines.push(out.join(''));
  }

  return maskedLines;
}

function isCommentLine(content: string): boolean {
  const trimmed = content.trim();
  return (
    trimmed.startsWith('//') ||
    trimmed.startsWith('#') ||
    trimmed.startsWith('/*') ||
    trimmed.startsWith('*') ||
    trimmed.startsWith('"""') ||
    trimmed.startsWith("'''")
  );
}

function normalizeTestBody(lines: string[]): string {
  return lines
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !isCommentLine(line))
    .join('\n')
    .replace(/(["'`])(?:\\.|(?!\1).)*\1/g, '<STR>')
    .replace(/\b\d+(?:\.\d+)?\b/g, '<NUM>')
    .replace(/\s+/g, ' ')
    .trim();
}

interface ExtractedTestBlock {
  name: string;
  startLine: number;
  bodyLines: string[];
  codeLines: string[];
  ignored: boolean;
  isJsStyle: boolean;
}

const ASSERTION_PATTERN =
  /\b(?:expect|assert\w*|should|rejects|resolves|toThrow|toBe\w*|toEqual|toStrictEqual|toContain\w*|toMatch\w*|toHave\w*|fail|verify)\s*[(.!]|(?:\b(?:t|require|assert|Assertions|Assert|pytest|unittest)\.(?:Error|Errorf|Fatal|Fatalf|Fail|FailNow|raises|warns|approx|[A-Z]\w+))|\bassert\b|\bassert_(?:eq|ne)!/;

const SMOKE_TEST_NAME_HINT = /\b(smoke|does not throw|doesn't throw|renders without crashing)\b/i;

function extractAddedTestBlocks(
  addedLines: AddedDiffLine[],
  codeOnlyLines: string[]
): ExtractedTestBlock[] {
  const blocks: ExtractedTestBlock[] = [];
  const testHeaderRegex =
    /^\s*(?:(?:it|test)(?:\.(?:only|skip|concurrent))?\s*\(\s*['"`]([^'"`]+)['"`]|def\s+(test_[a-zA-Z0-9_]+)\s*\(|func\s+(Test[a-zA-Z0-9_]+)\s*\()/;

  let current: ExtractedTestBlock | null = null;
  let lastLineNumber = -1;

  for (let idx = 0; idx < addedLines.length; idx += 1) {
    const entry = addedLines[idx];
    const codeOnly = codeOnlyLines[idx] ?? '';
    const prevEntry = idx > 0 ? addedLines[idx - 1] : null;
    const isContiguous = lastLineNumber === -1 || entry.lineNumber === lastLineNumber + 1;
    const match = entry.content.match(testHeaderRegex);

    if (match) {
      if (current && current.bodyLines.length >= 4) {
        blocks.push(current);
      }
      const headerIgnored =
        INLINE_IGNORE_REGEX.test(entry.content) ||
        Boolean(
          prevEntry &&
            prevEntry.lineNumber === entry.lineNumber - 1 &&
            NEXT_LINE_IGNORE_REGEX.test(prevEntry.content)
        );
      current = {
        name: match[1] || match[2] || match[3] || 'unnamed-test',
        startLine: entry.lineNumber,
        bodyLines: [],
        codeLines: [],
        ignored: headerIgnored,
        isJsStyle: Boolean(match[1]),
      };
    } else if (current) {
      if (!isContiguous) {
        if (current.bodyLines.length >= 4) {
          blocks.push(current);
        }
        current = null;
      } else {
        if (INLINE_IGNORE_REGEX.test(entry.content)) {
          current.ignored = true;
        }
        current.bodyLines.push(entry.content);
        current.codeLines.push(codeOnly);
      }
    }

    lastLineNumber = entry.lineNumber;
  }

  if (current && current.bodyLines.length >= 4) {
    blocks.push(current);
  }

  return blocks;
}

export function scanPullRequestDiff(
  files: PullRequestDiffFile[],
  options: BloatScanOptions
): BloatScanResult {
  const customTestPatterns = compilePathGlobs(options.testFilePatterns);
  const enableTestScan = options.enableTestScan !== false;
  const enableWorkflowScan = options.enableWorkflowScan !== false;
  const findings: BloatFinding[] = [];
  const ignored = (options.ignorePaths ?? []).flatMap(expandBraces).map(globToRegExp);
  const disabled = new Set(options.disabledRules ?? []);
  for (const rule of disabled) {
    if (!Object.hasOwn(KNOWN_RULES, rule)) {
      (options.warn ?? console.warn)(`Unknown disabled rule ID: ${rule}`);
    }
  }
  const enabled = (rule: BloatRuleId) => !disabled.has(rule);
  let filesScanned = 0;
  let testFilesChanged = 0;
  let addedTestLines = 0;
  let addedSourceLines = 0;

  const duplicateBodyMap = new Map<
    string,
    Array<{ file: string; name: string; line: number }>
  >();

  for (const file of files) {
    const normalizedPath = file.filename.replace(/\\/g, '/').replace(/^\.\//, '');
    if (ignored.some((pattern) => pattern.test(normalizedPath))) continue;
    filesScanned += 1;
    // Rule group W: GitHub Actions workflow YAML cost & safety guard
    if (enableWorkflowScan && isWorkflowFile(file.filename)) {
      findings.push(
        ...scanWorkflowFile(file, {
          runnerRates: options.runnerRates,
        }).filter((finding) => enabled(finding.ruleId))
      );
      continue;
    }

    if (!enableTestScan) {
      continue;
    }

    const isFixture = isFixtureOrSnapshotFile(file.filename);
    const isTest = !isFixture && isTestFile(file.filename, customTestPatterns);

    if (isTest) {
      testFilesChanged += 1;
      addedTestLines += file.additions;
    } else if (!isFixture && isSourceCodeFile(file.filename)) {
      addedSourceLines += file.additions;
    }

    // Rule 1: Oversized test fixture / snapshot files
    if (enabled('oversized-fixture') && isFixture && file.status !== 'removed') {
      let sizeBytes = file.sizeBytes ?? 0;
      if (sizeBytes === 0 && options.cwd) {
        const diskPath = resolve(options.cwd, file.filename);
        if (existsSync(diskPath) && statSync(diskPath).isFile()) {
          sizeBytes = statSync(diskPath).size;
        }
      }
      if (sizeBytes === 0 && file.patch) {
        const addedBytes = extractAddedLinesFromPatch(file.patch).reduce(
          (acc, l) => acc + Buffer.byteLength(l.content, 'utf8') + 1,
          0
        );
        sizeBytes = addedBytes;
      }

      const sizeKb = Math.round((sizeBytes / 1024) * 10) / 10;
      if (sizeKb > options.maxFixtureKb) {
        findings.push({
          ruleId: 'oversized-fixture',
          severity: sizeKb > options.maxFixtureKb * 3 ? 'high' : 'medium',
          file: file.filename,
          message: `Fixture/snapshot file is ${sizeKb} KB (limit: ${options.maxFixtureKb} KB).`,
          suggestion:
            'Trim unnecessary fields, generate synthetic fixtures programmatically, or replace broad snapshots with targeted assertions.',
        });
      }
    }

    if (!isTest || !file.patch) {
      continue;
    }

    const addedLines = extractAddedLinesFromPatch(file.patch);
    const codeOnlyLines = maskStringsAndComments(addedLines, file.filename);

    // Rule 2 & 3: Hardcoded sleeps and unmocked external network calls in added test code
    for (let idx = 0; idx < addedLines.length; idx += 1) {
      const entry = addedLines[idx];
      const codeOnly = codeOnlyLines[idx] ?? '';
      const prevEntry = idx > 0 ? addedLines[idx - 1] : null;

      // Inline or next-line suppression
      if (INLINE_IGNORE_REGEX.test(entry.content)) {
        continue;
      }
      if (
        prevEntry &&
        prevEntry.lineNumber === entry.lineNumber - 1 &&
        NEXT_LINE_IGNORE_REGEX.test(prevEntry.content)
      ) {
        continue;
      }

      if (codeOnly.trim().length === 0) {
        continue;
      }

      // Check hardcoded sleeps strictly against code outside string literals and comments
      for (const pattern of enabled('hardcoded-sleep') ? SLEEP_PATTERNS : []) {
        const match = codeOnly.match(pattern.regex);
        if (!match) {
          continue;
        }
        if (
          pattern.argGroup !== undefined &&
          ZERO_DELAY_LITERAL_REGEX.test(match[pattern.argGroup] ?? '')
        ) {
          continue;
        }
        if (pattern.label.startsWith('setTimeout')) {
          const delayMs = Number.parseInt(match[1] ?? '0', 10);
          if (delayMs < 500) {
            continue;
          }
        }
        findings.push({
          ruleId: 'hardcoded-sleep',
          severity: 'high',
          file: file.filename,
          line: entry.lineNumber,
          message: `Hardcoded delay detected in test (${pattern.label}).`,
          suggestion:
            'Use fake timers, explicit condition polling (waitFor), or event-driven synchronization instead of fixed sleeps.',
          snippet: entry.content.trim().slice(0, 120),
        });
        break;
      }

      // Check unmocked external HTTP calls only when the call identifier itself is real code (outside strings/comments)
      if (enabled('unmocked-network') && !MOCK_CONTEXT_HINT.test(codeOnly)) {
        for (const netMatch of entry.content.matchAll(NETWORK_CALL_REGEX)) {
          const matchIndex = netMatch.index ?? -1;
          if (matchIndex < 0 || codeOnly[matchIndex] === ' ') {
            continue; // Inside a string literal or comment
          }
          const host = (netMatch[1] ?? '').split(':')[0].toLowerCase();
          if (host && !LOCAL_OR_MOCK_HOSTS.has(host) && !host.endsWith('.local')) {
            findings.push({
              ruleId: 'unmocked-network',
              severity: 'high',
              file: file.filename,
              line: entry.lineNumber,
              message: `Potentially unmocked external HTTP call to "${host}" inside a test.`,
              suggestion:
                'Mock external HTTP dependencies (e.g., MSW, nock, responses, httptest) so CI runs stay fast and deterministic.',
              snippet: entry.content.trim().slice(0, 120),
            });
            break;
          }
        }
      }
    }

    // Rule 4 & 5: Duplicate copy-pasted test blocks and assertionless AI-generated tests
    const blocks = extractAddedTestBlocks(addedLines, codeOnlyLines);
    for (const block of blocks) {
      const signature = normalizeTestBody(block.bodyLines);
      if (enabled('duplicate-test-block') && signature.length >= 40) {
        const list = duplicateBodyMap.get(signature) ?? [];
        list.push({ file: file.filename, name: block.name, line: block.startLine });
        duplicateBodyMap.set(signature, list);
      }

      if (enabled('assertionless-test') && !block.ignored && !SMOKE_TEST_NAME_HINT.test(block.name)) {
        const nonEmptyCodeLines = block.codeLines
          .map((l) => l.trim())
          .filter((l) => l.length > 0 && !/^[}\]);,]+$/.test(l));
        const looksClosed =
          !block.isJsStyle ||
          block.bodyLines.some((l) => /^\s*\}\s*\)\s*;?\s*$/.test(l));
        const joinedCode = block.codeLines.join('\n');

        if (
          looksClosed &&
          nonEmptyCodeLines.length >= 3 &&
          !ASSERTION_PATTERN.test(joinedCode)
        ) {
          findings.push({
            ruleId: 'assertionless-test',
            severity: 'medium',
            file: file.filename,
            line: block.startLine,
            message: `Added test "${block.name}" (${nonEmptyCodeLines.length} statements) has no obvious assertions.`,
            suggestion:
              'Add explicit assertions (e.g., expect/assert) or remove no-op AI-generated tests that inflate CI time without catching regressions.',
          });
        }
      }
    }
  }

  for (const occurrences of duplicateBodyMap.values()) {
    if (occurrences.length >= 2) {
      const first = occurrences[0];
      const others = occurrences
        .slice(1, 4)
        .map((o) => `"${o.name}" (L${o.line})`)
        .join(', ');
      findings.push({
        ruleId: 'duplicate-test-block',
        severity: occurrences.length >= 3 ? 'high' : 'medium',
        file: first.file,
        line: first.line,
        message: `${occurrences.length} near-identical test blocks added ("${first.name}" matches ${others}).`,
        suggestion:
          'Consolidate repetitive cases into table-driven / parameterized tests (e.g., test.each, @pytest.mark.parametrize).',
      });
    }
  }

  // Rule 5: Disproportionate test-to-source bloat ratio
  let testToSourceRatio: number | null = null;
  if (addedSourceLines > 0 && addedTestLines > 0) {
    testToSourceRatio = Math.round((addedTestLines / addedSourceLines) * 10) / 10;
    if (
      enabled('test-to-source-ratio') &&
      addedTestLines >= options.minTestLinesForRatio &&
      testToSourceRatio > options.maxTestToSrcRatio
    ) {
      findings.push({
        ruleId: 'test-to-source-ratio',
        severity: 'low',
        file: '(PR-wide)',
        message: `Added ${addedTestLines} test lines vs ${addedSourceLines} source lines (${testToSourceRatio}x, threshold: ${options.maxTestToSrcRatio}x).`,
        suggestion:
          'Review AI-generated tests for redundant assertions or boilerplate cases that add CI runtime without new branch coverage.',
      });
    }
  }

  return {
    filesScanned,
    testFilesChanged,
    addedTestLines,
    addedSourceLines,
    testToSourceRatio,
    findings,
  };
}

/**
 * Parses a raw `git diff --unified=3` string into PullRequestDiffFile entries for local CLI usage.
 */
export function parseRawUnifiedDiff(rawDiff: string): PullRequestDiffFile[] {
  const sections = rawDiff.split(/^diff --git /m).filter((s) => s.trim().length > 0);
  const files: PullRequestDiffFile[] = [];

  for (const section of sections) {
    const lines = section.split(/\r?\n/);
    const header = lines[0] ?? '';
    const pathMatch = header.match(/^a\/(.+?)\s+b\/(.+)$/);
    if (!pathMatch) {
      continue;
    }
    const filename = pathMatch[2];
    const isDeleted = lines.some((l) => l.startsWith('deleted file mode'));
    const isNew = lines.some((l) => l.startsWith('new file mode'));
    const hunkStartIdx = lines.findIndex((l) => l.startsWith('@@ '));
    const patch = hunkStartIdx >= 0 ? lines.slice(hunkStartIdx).join('\n') : '';

    let additions = 0;
    let deletions = 0;
    if (patch) {
      let inHunk = false;
      for (const l of patch.split('\n')) {
        if (l.startsWith('@@ ')) {
          inHunk = true;
          continue;
        }
        if (!inHunk) {
          continue;
        }
        if (l.startsWith('+')) {
          additions += 1;
        } else if (l.startsWith('-')) {
          deletions += 1;
        }
      }
    }

    files.push({
      filename,
      status: isDeleted ? 'removed' : isNew ? 'added' : 'modified',
      additions,
      deletions,
      patch,
    });
  }

  return files;
}
