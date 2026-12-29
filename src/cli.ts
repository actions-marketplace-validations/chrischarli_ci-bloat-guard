import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  compilePathGlobs,
  isFixtureOrSnapshotFile,
  isSourceCodeFile,
  isTestFile,
  parseRawUnifiedDiff,
  scanPullRequestDiff,
} from './bloatScanner';
import { isWorkflowFile } from './workflowScanner';
import { parseTestReports, splitReportPaths } from './testReportParser';
import { evaluateBudgetGates } from './budget';
import { renderMarkdownReport } from './reporter';
import { GuardReport, PullRequestDiffFile } from './types';

const MAX_TEXT_READ_BYTES = 2 * 1024 * 1024; // 2 MB cap for reading untracked text files

function getArgValue(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx >= 0 && idx + 1 < args.length) {
    return args[idx + 1];
  }
  return undefined;
}

function hasFlag(args: string[], flag: string): boolean {
  return args.includes(flag);
}

function printHelp(stdout: (msg: string) => void): void {
  stdout(`ci-bloat-guard (local CLI)

Usage:
  ci-bloat-guard [options]

Options:
  --base <ref>                 Git base ref to diff against (default: HEAD)
  --reports <paths>            Comma-separated paths/globs for XML, JSON, or JSONL test reports
  --slow-ms <ms>               Slow test threshold in ms (default: 2000)
  --max-fixture-kb <kb>        Fixture/snapshot size warning limit in KB (default: 100)
  --max-bloat-findings <n>     Exit code 1 if high-severity findings exceed <n> (default: -1, disabled)
  --test-file-patterns <globs> Extend test-file matching with comma/newline-separated globs
  --ignore-paths <globs>       Comma/newline-separated paths to exclude from static scans
  --disabled-rules <ids>       Comma-separated rule IDs to disable
  --no-workflow-scan           Disable GitHub Actions workflow YAML cost guard
  --json                       Print JSON report instead of Markdown
  --help                       Show this help message
`);
}

export function collectUntrackedDiffFiles(cwd: string, testFilePatterns: string[] = []): PullRequestDiffFile[] {
  const customPatterns = compilePathGlobs(testFilePatterns);
  let rawList = '';
  try {
    rawList = execFileSync('git', ['ls-files', '--others', '--exclude-standard'], {
      cwd,
      encoding: 'utf8',
      maxBuffer: 10 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch {
    return [];
  }

  const untrackedPaths = rawList
    .split(/\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  const files: PullRequestDiffFile[] = [];
  for (const relPath of untrackedPaths) {
    const absPath = resolve(cwd, relPath);
    if (!existsSync(absPath)) {
      continue;
    }
    const stats = statSync(absPath);
    if (!stats.isFile()) {
      continue;
    }

    const isWorkflow = isWorkflowFile(relPath);
    const isFixture = !isWorkflow && isFixtureOrSnapshotFile(relPath);
    const isTest = !isWorkflow && !isFixture && isTestFile(relPath, customPatterns);
    const isSource = !isWorkflow && !isFixture && !isTest && isSourceCodeFile(relPath);

    let patch: string | undefined;
    let additions = 0;

    if ((isWorkflow || isTest || isSource) && stats.size <= MAX_TEXT_READ_BYTES) {
      const content = readFileSync(absPath, 'utf8');
      if (!content.includes('\u0000')) {
        const normalized = content.endsWith('\r\n')
          ? content.slice(0, -2)
          : content.endsWith('\n')
            ? content.slice(0, -1)
            : content;
        const lines = normalized.length === 0 ? [] : normalized.split(/\r?\n/);
        additions = lines.length;
        if ((isWorkflow || isTest) && lines.length > 0) {
          patch = `@@ -0,0 +1,${lines.length} @@\n${lines.map((l) => `+${l}`).join('\n')}`;
        }
      }
    }

    files.push({
      filename: relPath,
      status: 'added',
      additions,
      deletions: 0,
      patch,
      sizeBytes: stats.size,
    });
  }

  return files;
}

export interface CliExecutionResult {
  exitCode: number;
  output: string;
  report?: GuardReport;
}

export function runCli(
  argv: string[] = process.argv.slice(2),
  cwd: string = process.cwd()
): CliExecutionResult {
  let capturedOutput = '';
  const capture = (msg: string): void => {
    capturedOutput += capturedOutput ? `\n${msg}` : msg;
  };

  if (hasFlag(argv, '--help') || hasFlag(argv, '-h')) {
    printHelp(capture);
    return { exitCode: 0, output: capturedOutput };
  }

  const baseRef = getArgValue(argv, '--base') ?? 'HEAD';
  const reportsArg = getArgValue(argv, '--reports') ?? '';
  const testFilePatterns = splitReportPaths(getArgValue(argv, '--test-file-patterns') ?? '');
  const slowMs = Number(getArgValue(argv, '--slow-ms') ?? '2000');
  const maxFixtureKb = Number(getArgValue(argv, '--max-fixture-kb') ?? '100');
  const maxBloatFindings = Number(getArgValue(argv, '--max-bloat-findings') ?? '-1');
  const enableWorkflowScan = !hasFlag(argv, '--no-workflow-scan');
  const ignorePaths = splitReportPaths(getArgValue(argv, '--ignore-paths') ?? '');
  const disabledRules = splitReportPaths(getArgValue(argv, '--disabled-rules') ?? '');
  const warnings: string[] = [];
  const asJson = hasFlag(argv, '--json');

  let rawDiff = '';
  let diffNote = `Local CLI mode: scanned git diff against \`${baseRef}\` plus untracked files.`;
  try {
    rawDiff = execFileSync('git', ['diff', '--unified=3', baseRef], {
      cwd,
      encoding: 'utf8',
      maxBuffer: 25 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch {
    diffNote = `Local CLI mode: skipped git diff (ref \`${baseRef}\` not found yet); scanned untracked files.`;
  }

  const trackedFiles = parseRawUnifiedDiff(rawDiff);
  const trackedSet = new Set(trackedFiles.map((f) => f.filename));
  const untrackedFiles = collectUntrackedDiffFiles(cwd, testFilePatterns).filter(
    (f) => !trackedSet.has(f.filename)
  );
  const diffFiles = [...trackedFiles, ...untrackedFiles];

  const bloat = scanPullRequestDiff(diffFiles, {
    maxFixtureKb: Number.isFinite(maxFixtureKb) ? maxFixtureKb : 100,
    maxTestToSrcRatio: 5,
    minTestLinesForRatio: 150,
    cwd,
    enableWorkflowScan,
    testFilePatterns,
    ignorePaths,
    disabledRules,
    warn: (message) => warnings.push(message),
  });

  const reportPatterns = splitReportPaths(reportsArg);

  const tests =
    reportPatterns.length > 0
      ? parseTestReports({
          patterns: reportPatterns,
          slowTestThresholdMs: Number.isFinite(slowMs) ? slowMs : 2000,
          topSlowTests: 10,
          cwd,
        })
      : null;

  const notes = [diffNote, ...warnings];
  if (reportPatterns.length > 0 && !tests) {
    notes.push(
      `Configured \`--reports\` (${reportPatterns.join(', ')}) matched 0 readable test report files.`
    );
  }

  const ci = {
    currentRun: null,
    baseline: null,
    notes,
  };

  const budget = evaluateBudgetGates(ci, bloat, {
    maxDurationIncreasePct: 0,
    maxCostUsd: 0,
    maxBloatFindings: Number.isFinite(maxBloatFindings) ? maxBloatFindings : -1,
  });

  const report: GuardReport = {
    ci,
    tests,
    bloat,
    budget,
    generatedAtIso: new Date().toISOString(),
  };

  if (asJson) {
    capture(JSON.stringify(report, null, 2));
  } else {
    capture(renderMarkdownReport(report));
  }

  return {
    exitCode: budget.exceeded ? 1 : 0,
    output: capturedOutput,
    report,
  };
}

if (require.main === module) {
  const result = runCli(process.argv.slice(2), process.cwd());
  if (result.output) {
    console.log(result.output);
  }
  if (result.exitCode !== 0) {
    process.exitCode = result.exitCode;
  }
}
