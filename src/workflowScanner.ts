import { resolveRunnerRate } from './pricing';
import { BloatFinding, PullRequestDiffFile } from './types';

export interface WorkflowScanOptions {
  runnerRates?: Record<string, number>;
}

interface PatchLine {
  lineNumber: number;
  content: string;
}

interface ParsedHunk {
  firstNewLine: number;
  added: PatchLine[];
  removed: string[];
  context: PatchLine[];
  allNewLines: PatchLine[];
  allOldLines: string[];
}

const WORKFLOW_FILE_REGEX = /^\.github\/workflows\/[^/]+\.ya?ml$/i;
const INLINE_IGNORE_REGEX = /ci-bloat-guard-ignore(?!-next-line)\b/i;
const NEXT_LINE_IGNORE_REGEX = /ci-bloat-guard-ignore-next-line\b/i;

const NON_MATRIX_ARRAY_KEYS = new Set([
  'branches',
  'branches-ignore',
  'paths',
  'paths-ignore',
  'tags',
  'tags-ignore',
  'types',
  'needs',
  'runs-on',
  'secrets',
  'permissions',
  'include',
  'exclude',
  'workflows',
]);

const EXPENSIVE_RUNNER_TOKEN_REGEX =
  /\b(macos-[\w.-]+|windows-[\w.-]+|ubuntu-[\w.-]+-\d+-cores?)\b/gi;

const CACHE_ACTION_REGEX = /\buses\s*:\s*['"]?(?:actions\/cache|Swatinem\/rust-cache|actions\/setup-[\w-]+)@/i;
const EXPLICIT_CACHE_ACTION_REGEX = /\buses\s*:\s*['"]?(?:actions\/cache|Swatinem\/rust-cache)@/i;
const CACHE_INPUT_REGEX =
  /^\s*cache\s*:\s*['"]?(npm|yarn|pnpm|pip|pipenv|poetry|gradle|maven|sbt|go|cargo|bundler|composer|nuget|true)\b/i;

export function isWorkflowFile(filename: string): boolean {
  const normalized = filename.replace(/\\/g, '/');
  return WORKFLOW_FILE_REGEX.test(normalized);
}

function stripYamlComment(line: string): string {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
    } else if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
    } else if (ch === '#' && !inSingle && !inDouble) {
      return line.slice(0, i);
    }
  }
  return line;
}

function parsePatchHunks(patch: string): ParsedHunk[] {
  const lines = patch.split(/\r?\n/);
  const hunks: ParsedHunk[] = [];
  let current: ParsedHunk | null = null;
  let newLine = 0;

  for (const line of lines) {
    const hunkMatch = line.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    if (hunkMatch) {
      if (current) {
        hunks.push(current);
      }
      newLine = Number.parseInt(hunkMatch[1], 10);
      current = {
        firstNewLine: Math.max(1, newLine),
        added: [],
        removed: [],
        context: [],
        allNewLines: [],
        allOldLines: [],
      };
      continue;
    }

    if (!current) {
      continue;
    }

    if (line.startsWith('+')) {
      const entry = { lineNumber: newLine, content: line.slice(1) };
      current.added.push(entry);
      current.allNewLines.push(entry);
      newLine += 1;
    } else if (line.startsWith('-')) {
      const content = line.slice(1);
      current.removed.push(content);
      current.allOldLines.push(content);
    } else if (line.startsWith('\\')) {
      // No newline marker
    } else {
      const content = line.startsWith(' ') ? line.slice(1) : line;
      const entry = { lineNumber: newLine, content };
      current.context.push(entry);
      current.allNewLines.push(entry);
      current.allOldLines.push(content);
      newLine += 1;
    }
  }

  if (current) {
    hunks.push(current);
  }

  return hunks;
}

function extractRunsOnLabels(rawLine: string): string[] | null {
  const code = stripYamlComment(rawLine).trim();
  const match = code.match(/^runs-on\s*:\s*(.+)$/i);
  if (!match) {
    return null;
  }
  const value = match[1].trim();
  if (!value || value.includes('${{')) {
    return null;
  }
  if (value.startsWith('[') && value.endsWith(']')) {
    const items = value
      .slice(1, -1)
      .split(',')
      .map((s) => s.trim().replace(/^['"]|['"]$/g, ''))
      .filter(Boolean);
    return items.length > 0 ? items : null;
  }
  const single = value.replace(/^['"]|['"]$/g, '').trim();
  return single ? [single] : null;
}

function isLineIgnored(
  line: PatchLine,
  allNewLines: PatchLine[]
): boolean {
  if (INLINE_IGNORE_REGEX.test(line.content)) {
    return true;
  }
  const prev = allNewLines.find((entry) => entry.lineNumber === line.lineNumber - 1);
  if (prev && NEXT_LINE_IGNORE_REGEX.test(prev.content)) {
    return true;
  }
  return false;
}

function parseInlineArray(rawLine: string): { key: string; items: string[] } | null {
  const code = stripYamlComment(rawLine).trim();
  const match = code.match(/^([a-zA-Z0-9_-]+)\s*:\s*\[([^\]]*)\]\s*$/);
  if (!match) {
    return null;
  }
  const key = match[1].toLowerCase();
  if (NON_MATRIX_ARRAY_KEYS.has(key)) {
    return null;
  }
  const items = match[2]
    .split(',')
    .map((s) => s.trim().replace(/^['"]|['"]$/g, ''))
    .filter(Boolean);
  return { key, items };
}

function getIndent(line: string): number {
  const match = line.match(/^(\s*)/);
  return match ? match[1].length : 0;
}

function collectMatrixDimensions(
  lines: Array<{ content: string; lineNumber?: number }>
): Map<string, { count: number; lineNumber?: number }> {
  const dims = new Map<string, { count: number; lineNumber?: number }>();
  let matrixIndent: number | null = null;
  let currentDimKey: string | null = null;
  let currentDimIndent = -1;

  for (const entry of lines) {
    const code = stripYamlComment(entry.content);
    const trimmed = code.trim();
    if (!trimmed) {
      continue;
    }

    const indent = getIndent(code);

    if (/^matrix\s*:\s*$/i.test(trimmed)) {
      matrixIndent = indent;
      currentDimKey = null;
      currentDimIndent = -1;
      continue;
    }

    if (matrixIndent !== null && indent <= matrixIndent) {
      matrixIndent = null;
      currentDimKey = null;
      currentDimIndent = -1;
      continue;
    }

    if (matrixIndent === null) {
      continue;
    }

    const inline = parseInlineArray(code);
    if (inline && inline.items.length > 0) {
      dims.set(inline.key, { count: inline.items.length, lineNumber: entry.lineNumber });
      currentDimKey = null;
      continue;
    }

    const keyHeader = trimmed.match(/^([a-zA-Z0-9_-]+)\s*:\s*$/);
    if (keyHeader) {
      const key = keyHeader[1].toLowerCase();
      if (!NON_MATRIX_ARRAY_KEYS.has(key)) {
        currentDimKey = key;
        currentDimIndent = indent;
        if (!dims.has(key)) {
          dims.set(key, { count: 0, lineNumber: entry.lineNumber });
        }
      } else {
        currentDimKey = null;
      }
      continue;
    }

    if (currentDimKey && indent >= currentDimIndent && /^-\s+\S+/.test(trimmed)) {
      const existing = dims.get(currentDimKey) ?? { count: 0, lineNumber: entry.lineNumber };
      existing.count += 1;
      if (existing.lineNumber === undefined && entry.lineNumber !== undefined) {
        existing.lineNumber = entry.lineNumber;
      }
      dims.set(currentDimKey, existing);
    }
  }

  // Drop empty keys (e.g. non-list nested objects)
  for (const [k, v] of dims.entries()) {
    if (v.count === 0) {
      dims.delete(k);
    }
  }

  return dims;
}

export function scanWorkflowFile(
  file: PullRequestDiffFile,
  options: WorkflowScanOptions = {}
): BloatFinding[] {
  if (!isWorkflowFile(file.filename) || file.status === 'removed' || !file.patch) {
    return [];
  }

  const findings: BloatFinding[] = [];
  const runnerRates = options.runnerRates ?? {};
  const linuxBaseline = resolveRunnerRate(['ubuntu-latest'], runnerRates).ratePerMinUsd || 0.008;
  const hunks = parsePatchHunks(file.patch);

  const allAdded: PatchLine[] = [];
  const allRemoved: string[] = [];
  const allNewLines: PatchLine[] = [];
  let firstHunkLine = 1;

  for (const hunk of hunks) {
    if (allNewLines.length === 0) {
      firstHunkLine = hunk.firstNewLine;
    }
    allAdded.push(...hunk.added);
    allRemoved.push(...hunk.removed);
    allNewLines.push(...hunk.allNewLines);
  }

  // 1. Expensive runner additions / upgrades
  for (const hunk of hunks) {
    let removedMaxRate = 0;
    let removedBestLabel: string | null = null;
    const removedRunnerTokens = new Set<string>();

    for (const removedLine of hunk.removed) {
      const labels = extractRunsOnLabels(removedLine);
      if (labels) {
        const resolved = resolveRunnerRate(labels, runnerRates);
        if (resolved.ratePerMinUsd > removedMaxRate) {
          removedMaxRate = resolved.ratePerMinUsd;
          removedBestLabel = resolved.label;
        }
      }
      const cleanRemoved = stripYamlComment(removedLine);
      for (const m of cleanRemoved.matchAll(EXPENSIVE_RUNNER_TOKEN_REGEX)) {
        removedRunnerTokens.add(m[1].toLowerCase());
      }
    }

    const reportedRunnerKeys = new Set<string>();

    for (const addedLine of hunk.added) {
      if (isLineIgnored(addedLine, hunk.allNewLines)) {
        continue;
      }

      const code = stripYamlComment(addedLine.content).trim();
      if (!code) {
        continue;
      }

      const runsOnLabels = extractRunsOnLabels(addedLine.content);
      if (runsOnLabels) {
        const resolved = resolveRunnerRate(runsOnLabels, runnerRates);
        if (
          resolved.ratePerMinUsd >= linuxBaseline * 2 &&
          resolved.ratePerMinUsd > removedMaxRate
        ) {
          const multiplier = Math.round((resolved.ratePerMinUsd / linuxBaseline) * 10) / 10;
          const severity = resolved.ratePerMinUsd >= linuxBaseline * 4 ? 'high' : 'medium';
          const message =
            removedBestLabel && removedMaxRate > 0
              ? `Switched runner from "${removedBestLabel}" ($${removedMaxRate.toFixed(3)}/min) to "${resolved.label}" ($${resolved.ratePerMinUsd.toFixed(3)}/min, ${Math.round((resolved.ratePerMinUsd / removedMaxRate) * 10) / 10}x per-minute cost).`
              : `Added expensive runner "${resolved.label}" ($${resolved.ratePerMinUsd.toFixed(3)}/min, ${multiplier}x standard Linux rate).`;

          findings.push({
            ruleId: 'workflow-expensive-runner',
            severity,
            file: file.filename,
            line: addedLine.lineNumber,
            message,
            suggestion:
              'Keep PR checks on standard Linux runners (ubuntu-latest) and reserve macOS / large runners for release, nightly, or platform-specific jobs.',
            snippet: addedLine.content.trim().slice(0, 120),
          });
          reportedRunnerKeys.add(`${addedLine.lineNumber}:${resolved.label}`);
        }
        continue;
      }

      // Also detect expensive runners added directly inside matrix os/runner lists
      const looksLikeMatrixRunner =
        /^(?:os|runner|runners|platform)\s*:/i.test(code) ||
        /^-\s*['"]?(?:macos-|windows-|ubuntu-[\w.-]+-\d+-cores?)/i.test(code);
      if (looksLikeMatrixRunner) {
        for (const m of code.matchAll(EXPENSIVE_RUNNER_TOKEN_REGEX)) {
          const token = m[1].toLowerCase();
          if (removedRunnerTokens.has(token)) {
            continue;
          }
          const resolved = resolveRunnerRate([token], runnerRates);
          if (resolved.ratePerMinUsd < linuxBaseline * 2) {
            continue;
          }
          const key = `${addedLine.lineNumber}:${resolved.label}`;
          if (reportedRunnerKeys.has(key)) {
            continue;
          }
          reportedRunnerKeys.add(key);

          const multiplier = Math.round((resolved.ratePerMinUsd / linuxBaseline) * 10) / 10;
          const severity = resolved.ratePerMinUsd >= linuxBaseline * 4 ? 'high' : 'medium';
          findings.push({
            ruleId: 'workflow-expensive-runner',
            severity,
            file: file.filename,
            line: addedLine.lineNumber,
            message: `Added expensive matrix runner "${resolved.label}" ($${resolved.ratePerMinUsd.toFixed(3)}/min, ${multiplier}x standard Linux rate).`,
            suggestion:
              'Limit macOS / high-core matrix entries to main-branch or scheduled runs so every PR push does not multiply compute bills.',
            snippet: addedLine.content.trim().slice(0, 120),
          });
        }
      }
    }
  }

  // 2. Matrix expansion detection
  const hasMatrixContext =
    allNewLines.some((l) => /^\s*matrix\s*:/i.test(stripYamlComment(l.content))) ||
    allRemoved.some((l) => /^\s*matrix\s*:/i.test(stripYamlComment(l)));

  if (hasMatrixContext) {
    const newDims = collectMatrixDimensions(allNewLines);
    const oldCombined = hunks.flatMap((h) => h.allOldLines.map((content) => ({ content })));
    const oldDims = collectMatrixDimensions(oldCombined);

    let matrixReported = false;

    if (newDims.size > 0) {
      let newProduct = 1;
      let oldProduct = 1;
      let hasOldMatrix = false;
      const summaryParts: string[] = [];
      let reportLine = firstHunkLine;

      for (const [key, info] of newDims.entries()) {
        newProduct *= info.count;
        summaryParts.push(`${key}: ${info.count}`);
        if (info.lineNumber !== undefined) {
          reportLine = info.lineNumber;
        }
        const prev = oldDims.get(key);
        if (prev && prev.count > 0) {
          oldProduct *= prev.count;
          hasOldMatrix = true;
        }
      }

      const matrixAnchorLine = allAdded.find((l) =>
        /^\s*(?:matrix|[a-zA-Z0-9_-]+)\s*:/i.test(stripYamlComment(l.content))
      );
      if (matrixAnchorLine) {
        reportLine = matrixAnchorLine.lineNumber;
      }

      const anchorObj = allNewLines.find((l) => l.lineNumber === reportLine);
      const ignored = anchorObj ? isLineIgnored(anchorObj, allNewLines) : false;

      if (!ignored && newProduct >= 6 && (!hasOldMatrix || newProduct > oldProduct)) {
        const growthDesc = hasOldMatrix
          ? `from ${oldProduct} to ${newProduct} combinations`
          : `to ${newProduct} combinations`;
        findings.push({
          ruleId: 'workflow-matrix-expansion',
          severity: newProduct >= 8 ? 'high' : 'medium',
          file: file.filename,
          line: reportLine,
          message: `Workflow matrix expands ${growthDesc} (${summaryParts.join(' x ')}), multiplying CI job runs per PR.`,
          suggestion:
            'Keep PR matrices minimal (e.g., primary LTS version) and run full version/OS matrices on main pushes or nightly schedules.',
        });
        matrixReported = true;
      }
    }

    // Fallback: inline array growth on a single matrix key when hunk does not show other dimensions
    if (!matrixReported) {
      for (const hunk of hunks) {
        const removedArrays = new Map<string, number>();
        for (const r of hunk.removed) {
          const parsed = parseInlineArray(r);
          if (parsed) {
            removedArrays.set(parsed.key, parsed.items.length);
          }
        }
        for (const addedLine of hunk.added) {
          if (isLineIgnored(addedLine, hunk.allNewLines)) {
            continue;
          }
          const parsed = parseInlineArray(addedLine.content);
          if (!parsed) {
            continue;
          }
          const prevCount = removedArrays.get(parsed.key) ?? 0;
          const delta = parsed.items.length - prevCount;
          if ((prevCount > 0 && delta >= 2 && parsed.items.length >= 3) || (prevCount === 0 && parsed.items.length >= 4)) {
            findings.push({
              ruleId: 'workflow-matrix-expansion',
              severity: parsed.items.length >= 6 || delta >= 4 ? 'high' : 'medium',
              file: file.filename,
              line: addedLine.lineNumber,
              message:
                prevCount > 0
                  ? `Matrix dimension "${parsed.key}" grew from ${prevCount} to ${parsed.items.length} entries (+${delta} multiplied jobs).`
                  : `Added matrix dimension "${parsed.key}" with ${parsed.items.length} entries, multiplying CI job count.`,
              suggestion:
                'Trim PR matrix entries or restrict the full matrix to push-to-main / scheduled runs.',
              snippet: addedLine.content.trim().slice(0, 120),
            });
          }
        }
      }
    }
  }

  // 3. Removed concurrency / cancel-in-progress
  const removedConcurrencyBlock = allRemoved.some((l) =>
    /^\s*concurrency\s*:/i.test(stripYamlComment(l))
  );
  const addedConcurrencyBlock = allAdded.some((l) =>
    /^\s*concurrency\s*:/i.test(stripYamlComment(l.content))
  );
  const removedCancelInProgress = allRemoved.some((l) =>
    /^\s*cancel-in-progress\s*:\s*true\b/i.test(stripYamlComment(l))
  );
  const addedCancelInProgressTrue = allAdded.some((l) =>
    /^\s*cancel-in-progress\s*:\s*true\b/i.test(stripYamlComment(l.content))
  );
  const disabledCancelInProgress = allAdded.find((l) =>
    /^\s*cancel-in-progress\s*:\s*false\b/i.test(stripYamlComment(l.content))
  );

  if (
    (removedConcurrencyBlock && !addedConcurrencyBlock) ||
    (removedCancelInProgress && !addedCancelInProgressTrue) ||
    (disabledCancelInProgress && !isLineIgnored(disabledCancelInProgress, allNewLines))
  ) {
    const targetLine = disabledCancelInProgress?.lineNumber ?? firstHunkLine;
    const anchor = allNewLines.find((l) => l.lineNumber === targetLine);
    if (!anchor || !isLineIgnored(anchor, allNewLines)) {
      findings.push({
        ruleId: 'workflow-removed-concurrency',
        severity: 'medium',
        file: file.filename,
        line: targetLine,
        message: disabledCancelInProgress
          ? 'Disabled `concurrency.cancel-in-progress` in workflow.'
          : 'Removed `concurrency` / `cancel-in-progress: true` from workflow.',
        suggestion:
          'Keep `concurrency` with `cancel-in-progress: true` on PR workflows so rapid pushes automatically cancel superseded CI runs.',
      });
    }
  }

  // 4. Removed dependency caching
  const removedCacheAction = allRemoved.some((l) =>
    EXPLICIT_CACHE_ACTION_REGEX.test(stripYamlComment(l))
  );
  const removedCacheInput = allRemoved.some((l) =>
    CACHE_INPUT_REGEX.test(stripYamlComment(l))
  );
  const addedAnyCache = allAdded.some((l) => {
    const code = stripYamlComment(l.content);
    return (
      EXPLICIT_CACHE_ACTION_REGEX.test(code) ||
      CACHE_INPUT_REGEX.test(code) ||
      (CACHE_ACTION_REGEX.test(code) && /cache/i.test(code))
    );
  });

  if ((removedCacheAction || removedCacheInput) && !addedAnyCache) {
    const anchor = allNewLines.find((l) => l.lineNumber === firstHunkLine);
    if (!anchor || !isLineIgnored(anchor, allNewLines)) {
      findings.push({
        ruleId: 'workflow-removed-cache',
        severity: 'medium',
        file: file.filename,
        line: firstHunkLine,
        message: 'Removed dependency caching (`actions/cache` or `setup-*` cache input) from workflow.',
        suggestion:
          'Restore dependency caching so every CI run does not reinstall packages from scratch and inflate billed minutes.',
      });
    }
  }

  return findings;
}
