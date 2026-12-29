import * as core from '@actions/core';
import * as github from '@actions/github';
import {
  BloatFinding,
  CiAnalysisResult,
  ExecutionMode,
  GuardConfig,
  GuardReport,
  PullRequestDiffFile,
} from './types';
import { parseRunnerRatesJson } from './pricing';
import { analyzeCiRunAndBaseline } from './ciMetrics';
import { parseTestReports, splitReportPaths } from './testReportParser';
import { isFixtureOrSnapshotFile, scanPullRequestDiff } from './bloatScanner';
import { evaluateBudgetGates } from './budget';
import { renderMarkdownReport, STICKY_COMMENT_MARKER } from './reporter';

function parseNumberInput(name: string, defaultValue: number): number {
  const raw = core.getInput(name).trim();
  if (!raw) {
    return defaultValue;
  }
  const parsed = Number(raw);
  if (Number.isNaN(parsed)) {
    throw new Error(`Input "${name}" must be a valid number, received "${raw}".`);
  }
  return parsed;
}

function parseBooleanInput(name: string, defaultValue: boolean): boolean {
  const raw = core.getInput(name).trim().toLowerCase();
  if (!raw) {
    return defaultValue;
  }
  return raw === 'true' || raw === '1' || raw === 'yes';
}

export function readConfigFromInputs(): GuardConfig {
  const modeRaw = (core.getInput('mode').trim().toLowerCase() || 'auto') as ExecutionMode;
  if (!['auto', 'pull_request', 'workflow_run'].includes(modeRaw)) {
    throw new Error(`Invalid mode "${modeRaw}". Expected auto, pull_request, or workflow_run.`);
  }

  return {
    githubToken: core.getInput('github-token') || process.env.GITHUB_TOKEN || '',
    mode: modeRaw,
    workflowName: core.getInput('workflow-name').trim(),
    baseBranch: core.getInput('base-branch').trim(),
    baselineRuns: Math.max(0, Math.floor(parseNumberInput('baseline-runs', 5))),
    testReportPaths: splitReportPaths(core.getInput('test-report-paths')),
    slowTestThresholdMs: Math.max(1, parseNumberInput('slow-test-threshold-ms', 2000)),
    topSlowTests: Math.max(1, Math.floor(parseNumberInput('top-slow-tests', 10))),
    enableBloatScan: parseBooleanInput('enable-bloat-scan', true),
    testFilePatterns: splitReportPaths(core.getInput('test-file-patterns')),
    enableWorkflowScan: parseBooleanInput('enable-workflow-scan', true),
    ignorePaths: splitReportPaths(core.getInput('ignore-paths')),
    disabledRules: splitReportPaths(core.getInput('disabled-rules')),
    maxFixtureKb: Math.max(1, parseNumberInput('max-fixture-kb', 100)),
    maxTestToSrcRatio: Math.max(1, parseNumberInput('max-test-to-src-ratio', 5)),
    minTestLinesForRatio: Math.max(1, Math.floor(parseNumberInput('min-test-lines-for-ratio', 150))),
    maxDurationIncreasePct: Math.max(0, parseNumberInput('max-duration-increase-pct', 0)),
    maxCostUsd: Math.max(0, parseNumberInput('max-cost-usd', 0)),
    maxBloatFindings: Math.floor(parseNumberInput('max-bloat-findings', -1)),
    failOnBudgetExceeded: parseBooleanInput('fail-on-budget-exceeded', false),
    postComment: parseBooleanInput('post-comment', true),
    writeJobSummary: parseBooleanInput('write-job-summary', true),
    runnerRates: parseRunnerRatesJson(core.getInput('runner-rates-json')),
    enableMonthlyProjection: parseBooleanInput('enable-monthly-projection', false),
    monthlyRunsEstimate: Math.max(0, Math.floor(parseNumberInput('monthly-runs-estimate', 0))),
    projectionWindowDays: Math.min(
      30,
      Math.max(7, Math.floor(parseNumberInput('projection-window-days', 30)))
    ),
  };
}

export interface ResolvedEventTarget {
  effectiveMode: 'pull_request' | 'workflow_run';
  targetRunId: number;
  workflowNameHint: string;
  prNumber: number | null;
  baseBranch: string;
}

export async function resolveEventTarget(
  octokit: ReturnType<typeof github.getOctokit>,
  config: GuardConfig
): Promise<ResolvedEventTarget> {
  const { context } = github;
  const { owner, repo } = context.repo;
  const isWorkflowRun =
    config.mode === 'workflow_run' ||
    (config.mode === 'auto' && context.eventName === 'workflow_run');

  if (isWorkflowRun) {
    const wfRun = context.payload.workflow_run as
      | {
          id?: number;
          name?: string;
          head_sha?: string;
          pull_requests?: Array<{ number: number; base?: { ref?: string } }>;
        }
      | undefined;

    const targetRunId = wfRun?.id ?? context.runId;
    const workflowNameHint = config.workflowName || wfRun?.name || context.workflow;
    let prNumber: number | null = wfRun?.pull_requests?.[0]?.number ?? null;
    let baseBranch = config.baseBranch || wfRun?.pull_requests?.[0]?.base?.ref || '';

    if (!prNumber && wfRun?.head_sha) {
      try {
        const assoc = await octokit.rest.repos.listPullRequestsAssociatedWithCommit({
          owner,
          repo,
          commit_sha: wfRun.head_sha,
        });
        if (assoc.data.length > 0) {
          prNumber = assoc.data[0].number;
          baseBranch = baseBranch || assoc.data[0].base.ref;
        }
      } catch (err) {
        core.debug(`Could not look up associated PR for commit ${wfRun.head_sha}: ${String(err)}`);
      }
    }

    if (prNumber && !baseBranch) {
      try {
        const pr = await octokit.rest.pulls.get({ owner, repo, pull_number: prNumber });
        baseBranch = pr.data.base.ref;
      } catch (err) {
        core.debug(`Could not fetch PR #${prNumber} base branch: ${String(err)}`);
      }
    }

    return {
      effectiveMode: 'workflow_run',
      targetRunId,
      workflowNameHint,
      prNumber,
      baseBranch: baseBranch || 'main',
    };
  }

  const prPayload = context.payload.pull_request as
    | { number?: number; base?: { ref?: string } }
    | undefined;
  return {
    effectiveMode: 'pull_request',
    targetRunId: context.runId,
    workflowNameHint: config.workflowName || context.workflow,
    prNumber: prPayload?.number ?? null,
    baseBranch: config.baseBranch || prPayload?.base?.ref || 'main',
  };
}

const GRAPHQL_BLOB_BATCH_SIZE = 50;
const HEX_SHA_REGEX = /^[0-9a-f]{40}$/i;

export async function fetchBlobSizesBatch(
  octokit: ReturnType<typeof github.getOctokit>,
  owner: string,
  repo: string,
  shas: string[]
): Promise<Map<string, number>> {
  const sizes = new Map<string, number>();
  const uniqueShas = Array.from(new Set(shas.filter((s) => HEX_SHA_REGEX.test(s))));
  if (uniqueShas.length === 0) {
    return sizes;
  }

  // Prefer batched GitHub GraphQL byteSize lookup (no base64 content download)
  if (typeof octokit.graphql === 'function') {
    let graphqlSucceeded = true;
    for (let offset = 0; offset < uniqueShas.length; offset += GRAPHQL_BLOB_BATCH_SIZE) {
      const batch = uniqueShas.slice(offset, offset + GRAPHQL_BLOB_BATCH_SIZE);
      const varDecls = batch.map((_, idx) => `$oid${idx}: GitObjectID!`).join(', ');
      const fields = batch
        .map((_, idx) => `f${idx}: object(oid: $oid${idx}) { ... on Blob { byteSize } }`)
        .join('\n      ');
      const query = `query($owner: String!, $repo: String!, ${varDecls}) {
  repository(owner: $owner, name: $repo) {
      ${fields}
  }
}`;
      const variables: Record<string, string> = { owner, repo };
      batch.forEach((sha, idx) => {
        variables[`oid${idx}`] = sha;
      });

      try {
        const res = (await octokit.graphql(query, variables)) as {
          repository?: Record<string, { byteSize?: number } | null>;
        };
        const repoData = res?.repository ?? {};
        batch.forEach((sha, idx) => {
          const byteSize = repoData[`f${idx}`]?.byteSize;
          if (typeof byteSize === 'number' && byteSize >= 0) {
            sizes.set(sha, byteSize);
          }
        });
      } catch (err) {
        core.debug(`GraphQL byteSize batch query failed, falling back to REST getBlob: ${String(err)}`);
        graphqlSucceeded = false;
        break;
      }
    }

    if (graphqlSucceeded) {
      return sizes;
    }
  }

  // Fallback: bounded-concurrency REST git.getBlob for any SHAs not resolved via GraphQL
  const missing = uniqueShas.filter((sha) => !sizes.has(sha));
  const concurrency = 5;
  for (let i = 0; i < missing.length; i += concurrency) {
    const chunk = missing.slice(i, i + concurrency);
    await Promise.all(
      chunk.map(async (sha) => {
        try {
          const blob = await octokit.rest.git.getBlob({ owner, repo, file_sha: sha });
          if (typeof blob.data.size === 'number' && blob.data.size >= 0) {
            sizes.set(sha, blob.data.size);
          }
        } catch (err) {
          core.debug(`REST getBlob failed for sha ${sha}: ${String(err)}`);
        }
      })
    );
  }

  return sizes;
}

type PrDiffFileItem = Awaited<
  ReturnType<ReturnType<typeof github.getOctokit>['rest']['pulls']['listFiles']>
>['data'][number];

type IssueCommentItem = Awaited<
  ReturnType<ReturnType<typeof github.getOctokit>['rest']['issues']['listComments']>
>['data'][number];

export async function fetchPrDiffFiles(
  octokit: ReturnType<typeof github.getOctokit>,
  owner: string,
  repo: string,
  prNumber: number
): Promise<PullRequestDiffFile[]> {
  const rawFiles: PrDiffFileItem[] = await octokit.paginate(octokit.rest.pulls.listFiles, {
    owner,
    repo,
    pull_number: prNumber,
    per_page: 100,
  });

  const fixtureShas = rawFiles
    .filter((f) => f.status !== 'removed' && isFixtureOrSnapshotFile(f.filename))
    .map((f) => f.sha)
    .filter((sha): sha is string => typeof sha === 'string' && sha.length > 0);

  const blobSizes = await fetchBlobSizesBatch(octokit, owner, repo, fixtureShas);

  return rawFiles.map((f) => ({
    filename: f.filename,
    status: f.status,
    additions: f.additions,
    deletions: f.deletions,
    patch: f.patch,
    sizeBytes:
      f.status !== 'removed' && isFixtureOrSnapshotFile(f.filename) && f.sha
        ? blobSizes.get(f.sha)
        : undefined,
  }));
}

export async function upsertPrComment(
  octokit: ReturnType<typeof github.getOctokit>,
  owner: string,
  repo: string,
  prNumber: number,
  body: string
): Promise<void> {
  const comments: IssueCommentItem[] = await octokit.paginate(octokit.rest.issues.listComments, {
    owner,
    repo,
    issue_number: prNumber,
    per_page: 100,
  });

  const existing = comments.find(
    (c) => c.user?.type === 'Bot' && c.body?.includes(STICKY_COMMENT_MARKER)
  );
  if (existing) {
    await octokit.rest.issues.updateComment({
      owner,
      repo,
      comment_id: existing.id,
      body,
    });
    core.info(`Updated existing CI Bloat Guard comment #${existing.id} on PR #${prNumber}.`);
  } else {
    const created = await octokit.rest.issues.createComment({
      owner,
      repo,
      issue_number: prNumber,
      body,
    });
    core.info(`Created CI Bloat Guard comment #${created.data.id} on PR #${prNumber}.`);
  }
}

export function emitBloatAnnotations(
  findings: BloatFinding[],
  maxAnnotations = 10,
  sink: Pick<typeof core, 'warning' | 'notice'> = core
): void {
  const limit = Math.max(0, maxAnnotations);
  for (const finding of findings.slice(0, limit)) {
    const hasFile = Boolean(finding.file) && !finding.file.startsWith('(');
    const props: core.AnnotationProperties = {
      title: `CI Bloat Guard (${finding.ruleId})`,
      ...(hasFile ? { file: finding.file } : {}),
      ...(hasFile && finding.line ? { startLine: finding.line } : {}),
    };
    const text = finding.suggestion
      ? `${finding.message} ${finding.suggestion}`
      : finding.message;

    if (finding.severity === 'low') {
      sink.notice(text, props);
    } else {
      sink.warning(text, props);
    }
  }
}

export async function run(): Promise<void> {
  try {
    const config = readConfigFromInputs();
    const { context } = github;
    const { owner, repo } = context.repo;

    let ciResult: CiAnalysisResult = { currentRun: null, baseline: null, notes: [] };
    let prNumber: number | null = null;
    let octokit: ReturnType<typeof github.getOctokit> | null = null;

    if (config.githubToken) {
      octokit = github.getOctokit(config.githubToken);
      const target = await resolveEventTarget(octokit, config);
      prNumber = target.prNumber;

      ciResult = await analyzeCiRunAndBaseline({
        actionsApi: octokit.rest.actions as unknown as Parameters<
          typeof analyzeCiRunAndBaseline
        >[0]['actionsApi'],
        owner,
        repo,
        targetRunId: target.targetRunId,
        baseBranch: target.baseBranch,
        baselineRunsCount: config.baselineRuns,
        workflowNameHint: target.workflowNameHint,
        customRates: config.runnerRates,
        isPullRequestMode: target.effectiveMode === 'pull_request',
        currentJobName: target.effectiveMode === 'pull_request' ? context.job : undefined,
        enableMonthlyProjection: config.enableMonthlyProjection,
        monthlyRunsEstimate: config.monthlyRunsEstimate,
        projectionWindowDays: config.projectionWindowDays,
      });
    } else {
      ciResult.notes.push(
        'No github-token provided; skipped GitHub Actions baseline cost analysis and PR comment.'
      );
    }

    const testSummary =
      config.testReportPaths.length > 0
        ? parseTestReports({
            patterns: config.testReportPaths,
            slowTestThresholdMs: config.slowTestThresholdMs,
            topSlowTests: config.topSlowTests,
          })
        : null;

    if (config.testReportPaths.length > 0 && !testSummary) {
      const zeroMatchMsg = `Configured \`test-report-paths\` (${config.testReportPaths.join(', ')}) matched 0 readable test report files.`;
      core.warning(zeroMatchMsg);
      ciResult.notes.push(zeroMatchMsg);
    }

    let bloatResult = null;
    if ((config.enableBloatScan || config.enableWorkflowScan) && octokit && prNumber) {
      try {
        const diffFiles = await fetchPrDiffFiles(octokit, owner, repo, prNumber);
        bloatResult = scanPullRequestDiff(diffFiles, {
          maxFixtureKb: config.maxFixtureKb,
          maxTestToSrcRatio: config.maxTestToSrcRatio,
          minTestLinesForRatio: config.minTestLinesForRatio,
          cwd: process.cwd(),
          enableTestScan: config.enableBloatScan,
          testFilePatterns: config.testFilePatterns,
          enableWorkflowScan: config.enableWorkflowScan,
          runnerRates: config.runnerRates,
          ignorePaths: config.ignorePaths,
          disabledRules: config.disabledRules,
          warn: core.warning,
        });
        emitBloatAnnotations(bloatResult.findings);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        core.warning(`Failed to scan PR #${prNumber} diff for test bloat: ${msg}`);
      }
    }

    const budget = evaluateBudgetGates(ciResult, bloatResult, {
      maxDurationIncreasePct: config.maxDurationIncreasePct,
      maxCostUsd: config.maxCostUsd,
      maxBloatFindings: config.maxBloatFindings,
    });

    const report: GuardReport = {
      ci: ciResult,
      tests: testSummary,
      bloat: bloatResult,
      budget,
      generatedAtIso: new Date().toISOString(),
    };

    const markdown = renderMarkdownReport(report);

    // Set Action outputs
    core.setOutput('total-duration-sec', String(ciResult.currentRun?.totalDurationSec ?? 0));
    core.setOutput(
      'wall-clock-duration-sec',
      String(ciResult.currentRun?.wallClockDurationSec ?? 0)
    );
    core.setOutput('billed-minutes', String(ciResult.currentRun?.totalBilledMinutes ?? 0));
    core.setOutput(
      'estimated-cost-usd',
      (ciResult.currentRun?.totalEstimatedCostUsd ?? 0).toFixed(4)
    );
    core.setOutput('duration-delta-sec', String(ciResult.baseline?.durationDeltaSec ?? 0));
    core.setOutput('duration-delta-pct', String(ciResult.baseline?.durationDeltaPct ?? 0));
    core.setOutput('cost-delta-usd', (ciResult.baseline?.costDeltaUsd ?? 0).toFixed(4));
    core.setOutput(
      'monthly-cost-delta-usd',
      (ciResult.monthlyProjection?.monthlyCostDeltaUsd ?? 0).toFixed(4)
    );
    core.setOutput('slow-tests-count', String(testSummary?.slowTestsCount ?? 0));
    core.setOutput('bloat-findings-count', String(bloatResult?.findings.length ?? 0));
    core.setOutput('budget-exceeded', String(budget.exceeded));

    if (config.writeJobSummary) {
      await core.summary.addRaw(markdown).write();
    }

    if (config.postComment && octokit && prNumber) {
      try {
        await upsertPrComment(octokit, owner, repo, prNumber, markdown);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        core.warning(
          `Could not post PR comment on #${prNumber} (${msg}). Ensure pull-requests: write permission is granted.`
        );
      }
    }

    if (config.failOnBudgetExceeded && budget.exceeded) {
      core.setFailed(
        `CI Bloat Guard budget exceeded: ${budget.violations.map((v) => v.message).join(' | ')}`
      );
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    core.setFailed(`ci-bloat-guard failed: ${message}`);
  }
}

if (require.main === module) {
  void run();
}
