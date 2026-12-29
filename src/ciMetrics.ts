import {
  BaselineComparison,
  CiAnalysisResult,
  JobMetric,
  MonthlyCostProjection,
  RawWorkflowJob,
  RunCostSummary,
} from './types';
import { calculateBillableMinutes, resolveRunnerRate, roundUsd } from './pricing';

const JOBS_PER_PAGE = 100;
const MAX_JOB_PAGES = 10;
const DAYS_PER_MONTH = 30;
const MIN_HISTORY_DAYS_FLOOR = 7;
const MS_PER_DAY = 86_400_000;

export interface ActionsApiClient {
  listJobsForWorkflowRun(params: {
    owner: string;
    repo: string;
    run_id: number;
    per_page?: number;
    page?: number;
  }): Promise<{ data: { total_count?: number; jobs: RawWorkflowJob[] } }>;
  listWorkflowRunsForRepo(params: {
    owner: string;
    repo: string;
    branch?: string;
    status?: string;
    per_page?: number;
  }): Promise<{
    data: {
      workflow_runs: Array<{
        id: number;
        name?: string | null;
        path?: string | null;
        workflow_id: number;
        conclusion: string | null;
        head_branch: string | null;
      }>;
    };
  }>;
  listWorkflowRuns(params: {
    owner: string;
    repo: string;
    workflow_id: number | string;
    branch?: string;
    event?: string;
    status?: string;
    created?: string;
    per_page?: number;
  }): Promise<{
    data: {
      total_count?: number;
      workflow_runs: Array<{
        id: number;
        name?: string | null;
        workflow_id: number;
        conclusion: string | null;
        head_branch: string | null;
        created_at?: string;
      }>;
    };
  }>;
  getWorkflowRun(params: {
    owner: string;
    repo: string;
    run_id: number;
  }): Promise<{
    data: {
      id: number;
      name?: string | null;
      workflow_id: number;
      head_branch: string | null;
    };
  }>;
}

export interface ComputeRunOptions {
  excludeIncompleteJobs?: boolean;
  excludeJobName?: string;
}

export async function listAllJobsForWorkflowRun(
  actionsApi: ActionsApiClient,
  owner: string,
  repo: string,
  runId: number
): Promise<RawWorkflowJob[]> {
  const allJobs: RawWorkflowJob[] = [];

  for (let page = 1; page <= MAX_JOB_PAGES; page += 1) {
    const res = await actionsApi.listJobsForWorkflowRun({
      owner,
      repo,
      run_id: runId,
      per_page: JOBS_PER_PAGE,
      page,
    });
    const batch = res.data.jobs ?? [];
    allJobs.push(...batch);

    const totalCount = res.data.total_count;
    if (
      batch.length < JOBS_PER_PAGE ||
      (typeof totalCount === 'number' && allJobs.length >= totalCount)
    ) {
      break;
    }
  }

  return allJobs;
}

export function computeRunCostSummary(
  runId: number,
  workflowName: string,
  rawJobs: RawWorkflowJob[],
  customRates: Record<string, number> = {},
  options: ComputeRunOptions = {}
): RunCostSummary {
  const jobs: JobMetric[] = [];
  let totalDurationSec = 0;
  let totalBilledMinutes = 0;
  let totalEstimatedCostUsd = 0;
  let excludedInProgressJobs = 0;
  let earliestStartMs: number | null = null;
  let latestEndMs: number | null = null;

  for (const job of rawJobs) {
    const isCompleted = job.status === 'completed' && Boolean(job.completed_at);

    if (options.excludeIncompleteJobs && !isCompleted) {
      if (job.conclusion !== 'skipped') {
        excludedInProgressJobs += 1;
      }
      continue;
    }

    if (options.excludeJobName && job.name === options.excludeJobName && !job.completed_at) {
      excludedInProgressJobs += 1;
      continue;
    }

    const durationSec = computeJobDurationSeconds(job);
    if (job.conclusion === 'skipped' && durationSec === 0) {
      continue;
    }

    if (job.started_at) {
      const startMs = Date.parse(job.started_at);
      const endMs = job.completed_at ? Date.parse(job.completed_at) : Date.now();
      if (!Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs >= startMs) {
        earliestStartMs =
          earliestStartMs === null ? startMs : Math.min(earliestStartMs, startMs);
        latestEndMs = latestEndMs === null ? endMs : Math.max(latestEndMs, endMs);
      }
    }

    const billedMinutes = calculateBillableMinutes(durationSec);
    const { label, ratePerMinUsd } = resolveRunnerRate(job.labels ?? [], customRates);
    const estimatedCostUsd = roundUsd(billedMinutes * ratePerMinUsd);

    totalDurationSec += durationSec;
    totalBilledMinutes += billedMinutes;
    totalEstimatedCostUsd = roundUsd(totalEstimatedCostUsd + estimatedCostUsd);

    jobs.push({
      id: job.id,
      name: job.name,
      runnerLabel: label,
      durationSec,
      billedMinutes,
      ratePerMinUsd,
      estimatedCostUsd,
      conclusion: job.conclusion,
    });
  }

  const wallClockDurationSec =
    earliestStartMs !== null && latestEndMs !== null && latestEndMs >= earliestStartMs
      ? Math.round((latestEndMs - earliestStartMs) / 1000)
      : 0;

  jobs.sort((a, b) => b.durationSec - a.durationSec);

  return {
    runId,
    workflowName,
    totalDurationSec,
    wallClockDurationSec,
    totalBilledMinutes,
    totalEstimatedCostUsd,
    excludedInProgressJobs,
    jobs,
  };
}

export function computeJobDurationSeconds(job: RawWorkflowJob): number {
  if (!job.started_at) {
    return 0;
  }
  const startMs = Date.parse(job.started_at);
  if (Number.isNaN(startMs)) {
    return 0;
  }
  const endMs = job.completed_at ? Date.parse(job.completed_at) : Date.now();
  if (Number.isNaN(endMs) || endMs < startMs) {
    return 0;
  }
  return Math.max(0, Math.round((endMs - startMs) / 1000));
}

export function computeBaselineComparison(
  current: RunCostSummary,
  baselineRuns: RunCostSummary[],
  baseBranch: string,
  source: 'base-branch' | 'recent-prs' = 'base-branch'
): BaselineComparison | null {
  if (baselineRuns.length === 0) {
    return null;
  }

  const count = baselineRuns.length;
  const avgDurationSec = Math.round(
    baselineRuns.reduce((sum, r) => sum + r.totalDurationSec, 0) / count
  );
  const avgWallClockSec = Math.round(
    baselineRuns.reduce((sum, r) => sum + r.wallClockDurationSec, 0) / count
  );
  const avgBilledMinutes =
    Math.round((baselineRuns.reduce((sum, r) => sum + r.totalBilledMinutes, 0) / count) * 10) /
    10;
  const avgCostUsd = roundUsd(
    baselineRuns.reduce((sum, r) => sum + r.totalEstimatedCostUsd, 0) / count
  );

  const durationDeltaSec = current.totalDurationSec - avgDurationSec;
  const durationDeltaPct =
    avgDurationSec > 0
      ? Math.round((durationDeltaSec / avgDurationSec) * 100 * 10) / 10
      : 0;
  const wallClockDeltaSec = current.wallClockDurationSec - avgWallClockSec;
  const billedMinutesDelta =
    Math.round((current.totalBilledMinutes - avgBilledMinutes) * 10) / 10;
  const costDeltaUsd = roundUsd(current.totalEstimatedCostUsd - avgCostUsd);

  return {
    baseBranch,
    source,
    sampleCount: count,
    avgDurationSec,
    avgWallClockSec,
    avgBilledMinutes,
    avgCostUsd,
    durationDeltaSec,
    durationDeltaPct,
    wallClockDeltaSec,
    billedMinutesDelta,
    costDeltaUsd,
  };
}

export function computeMonthlyCostProjectionFromEstimate(
  currentRun: RunCostSummary,
  baseline: BaselineComparison | null,
  monthlyRunsEstimate: number
): MonthlyCostProjection | null {
  const runs = Math.round(monthlyRunsEstimate);
  if (!Number.isFinite(runs) || runs <= 0) {
    return null;
  }

  return {
    source: 'configured',
    estimatedMonthlyRuns: runs,
    monthlyCostUsd: roundUsd(currentRun.totalEstimatedCostUsd * runs),
    monthlyCostDeltaUsd: baseline ? roundUsd(baseline.costDeltaUsd * runs) : null,
  };
}

export function computeMonthlyCostProjectionFromHistory(options: {
  currentRun: RunCostSummary;
  baseline: BaselineComparison | null;
  runTimestampsIso: string[];
  totalCountInWindow?: number;
  windowDays: number;
  nowMs?: number;
}): MonthlyCostProjection | null {
  const clampedWindow = Math.min(30, Math.max(7, Math.round(options.windowDays)));
  const nowMs = options.nowMs ?? Date.now();
  const parsedTimestamps = options.runTimestampsIso
    .map((iso) => Date.parse(iso))
    .filter((ms) => !Number.isNaN(ms) && ms <= nowMs);

  const sampleRuns = Math.max(
    parsedTimestamps.length,
    typeof options.totalCountInWindow === 'number' && options.totalCountInWindow > 0
      ? options.totalCountInWindow
      : 0
  );

  if (sampleRuns === 0) {
    return null;
  }

  const exceedsSinglePage =
    typeof options.totalCountInWindow === 'number' && options.totalCountInWindow > 100;

  let observedDays = clampedWindow;
  let shortHistory = false;

  if (!exceedsSinglePage && parsedTimestamps.length > 0) {
    const earliestMs = Math.min(...parsedTimestamps);
    const spanDays = Math.max(0, (nowMs - earliestMs) / MS_PER_DAY);
    if (spanDays < MIN_HISTORY_DAYS_FLOOR) {
      shortHistory = true;
      observedDays = Math.max(1, Math.round(spanDays * 10) / 10);
    } else {
      observedDays = Math.min(clampedWindow, Math.round(spanDays * 10) / 10);
    }
  }

  // Use a 7-day minimum floor when history is short so bursts in the first few hours
  // do not extrapolate into unrealistic monthly run totals.
  const effectiveDays = shortHistory ? MIN_HISTORY_DAYS_FLOOR : Math.max(observedDays, 1);
  const estimatedMonthlyRuns = Math.max(1, Math.round((sampleRuns / effectiveDays) * DAYS_PER_MONTH));

  return {
    source: 'workflow-history',
    estimatedMonthlyRuns,
    monthlyCostUsd: roundUsd(options.currentRun.totalEstimatedCostUsd * estimatedMonthlyRuns),
    monthlyCostDeltaUsd: options.baseline
      ? roundUsd(options.baseline.costDeltaUsd * estimatedMonthlyRuns)
      : null,
    sampleRuns,
    observedDays,
    shortHistory,
  };
}

async function resolveMonthlyProjection(options: {
  actionsApi: ActionsApiClient;
  owner: string;
  repo: string;
  workflowId: number;
  currentRun: RunCostSummary;
  baseline: BaselineComparison | null;
  enableMonthlyProjection?: boolean;
  monthlyRunsEstimate?: number;
  projectionWindowDays?: number;
  nowMs?: number;
  notes: string[];
}): Promise<MonthlyCostProjection | null> {
  const configuredRuns = options.monthlyRunsEstimate ?? 0;
  if (configuredRuns > 0) {
    return computeMonthlyCostProjectionFromEstimate(
      options.currentRun,
      options.baseline,
      configuredRuns
    );
  }

  if (!options.enableMonthlyProjection) {
    return null;
  }

  const windowDays = Math.min(30, Math.max(7, Math.round(options.projectionWindowDays ?? 30)));
  const nowMs = options.nowMs ?? Date.now();
  const sinceDate = new Date(nowMs - windowDays * MS_PER_DAY).toISOString().slice(0, 10);

  try {
    const historyRes = await options.actionsApi.listWorkflowRuns({
      owner: options.owner,
      repo: options.repo,
      workflow_id: options.workflowId,
      created: `>=${sinceDate}`,
      per_page: 100,
    });

    const timestamps = historyRes.data.workflow_runs
      .map((r) => r.created_at)
      .filter((t): t is string => typeof t === 'string' && t.length > 0);

    const projection = computeMonthlyCostProjectionFromHistory({
      currentRun: options.currentRun,
      baseline: options.baseline,
      runTimestampsIso: timestamps,
      totalCountInWindow: historyRes.data.total_count ?? historyRes.data.workflow_runs.length,
      windowDays,
      nowMs,
    });

    if (projection?.shortHistory) {
      options.notes.push(
        `Monthly CI cost projection is based on short workflow history (${projection.sampleRuns} run(s) over ${projection.observedDays}d; using a conservative 7-day floor). Set \`monthly-runs-estimate\` for a fixed cadence.`
      );
    }

    return projection;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    options.notes.push(`Skipped monthly CI cost projection (${msg}).`);
    return null;
  }
}

export async function analyzeCiRunAndBaseline(options: {
  actionsApi: ActionsApiClient;
  owner: string;
  repo: string;
  targetRunId: number;
  baseBranch: string;
  baselineRunsCount: number;
  workflowNameHint?: string;
  customRates: Record<string, number>;
  isPullRequestMode?: boolean;
  currentJobName?: string;
  enableMonthlyProjection?: boolean;
  monthlyRunsEstimate?: number;
  projectionWindowDays?: number;
  nowMs?: number;
}): Promise<CiAnalysisResult> {
  const notes: string[] = [];

  try {
    const runInfo = await options.actionsApi.getWorkflowRun({
      owner: options.owner,
      repo: options.repo,
      run_id: options.targetRunId,
    });
    const workflowId = runInfo.data.workflow_id;
    const workflowName =
      options.workflowNameHint || runInfo.data.name || `Workflow #${workflowId}`;

    const rawJobs = await listAllJobsForWorkflowRun(
      options.actionsApi,
      options.owner,
      options.repo,
      options.targetRunId
    );

    const currentRun = computeRunCostSummary(
      options.targetRunId,
      workflowName,
      rawJobs,
      options.customRates,
      {
        excludeIncompleteJobs: Boolean(options.isPullRequestMode),
        excludeJobName: options.currentJobName,
      }
    );

    if (currentRun.jobs.length === 0) {
      notes.push(
        `No completed sibling jobs found yet for this workflow run (${currentRun.excludedInProgressJobs} job(s) currently in progress). For full-workflow CI cost & baseline comparison, run ci-bloat-guard in a trailing job (\`needs: [...]\`) or via \`workflow_run\`.`
      );
      return { currentRun, baseline: null, monthlyProjection: null, notes };
    }

    if (options.isPullRequestMode && currentRun.excludedInProgressJobs > 1) {
      notes.push(
        `Skipped base-branch baseline comparison because ${currentRun.excludedInProgressJobs} jobs in this workflow are still in progress; comparing a partial run against completed baseline runs would skew deltas. Use \`needs: [...]\` or \`workflow_run\` for complete comparisons.`
      );
      return { currentRun, baseline: null, monthlyProjection: null, notes };
    }

    const baseBranch = options.baseBranch.trim();
    if (!baseBranch || options.baselineRunsCount <= 0) {
      const monthlyProjection = await resolveMonthlyProjection({
        actionsApi: options.actionsApi,
        owner: options.owner,
        repo: options.repo,
        workflowId,
        currentRun,
        baseline: null,
        enableMonthlyProjection: options.enableMonthlyProjection,
        monthlyRunsEstimate: options.monthlyRunsEstimate,
        projectionWindowDays: options.projectionWindowDays,
        nowMs: options.nowMs,
        notes,
      });
      return { currentRun, baseline: null, monthlyProjection, notes };
    }

    const fetchLimit = Math.min(30, Math.max(options.baselineRunsCount * 3, 10));
    const baselineRunList = await options.actionsApi.listWorkflowRuns({
      owner: options.owner,
      repo: options.repo,
      workflow_id: workflowId,
      branch: baseBranch,
      event: 'push',
      status: 'completed',
      per_page: fetchLimit,
    });

    let baselineSource: 'base-branch' | 'recent-prs' = 'base-branch';
    let successfulBaselineRuns = baselineRunList.data.workflow_runs
      .filter((r) => r.id !== options.targetRunId && r.conclusion === 'success')
      .slice(0, options.baselineRunsCount);

    // Fallback for PR-only workflows that never run on base-branch pushes
    if (successfulBaselineRuns.length === 0) {
      const prRunList = await options.actionsApi.listWorkflowRuns({
        owner: options.owner,
        repo: options.repo,
        workflow_id: workflowId,
        event: 'pull_request',
        status: 'completed',
        per_page: fetchLimit,
      });
      const recentPrRuns = prRunList.data.workflow_runs
        .filter((r) => r.id !== options.targetRunId && r.conclusion === 'success')
        .slice(0, options.baselineRunsCount);
      if (recentPrRuns.length > 0) {
        baselineSource = 'recent-prs';
        successfulBaselineRuns = recentPrRuns;
        notes.push(
          `No successful runs found on base branch \`${baseBranch}\`; using ${recentPrRuns.length} recent successful PR run(s) as fallback baseline.`
        );
      }
    }

    if (successfulBaselineRuns.length === 0) {
      notes.push(
        `No recent successful runs found on base branch \`${baseBranch}\` or recent PRs for workflow "${workflowName}" to establish a baseline.`
      );
      const monthlyProjection = await resolveMonthlyProjection({
        actionsApi: options.actionsApi,
        owner: options.owner,
        repo: options.repo,
        workflowId,
        currentRun,
        baseline: null,
        enableMonthlyProjection: options.enableMonthlyProjection,
        monthlyRunsEstimate: options.monthlyRunsEstimate,
        projectionWindowDays: options.projectionWindowDays,
        nowMs: options.nowMs,
        notes,
      });
      return { currentRun, baseline: null, monthlyProjection, notes };
    }

    const baselineSummaries: RunCostSummary[] = [];
    for (const run of successfulBaselineRuns) {
      const bJobs = await listAllJobsForWorkflowRun(
        options.actionsApi,
        options.owner,
        options.repo,
        run.id
      );
      const summary = computeRunCostSummary(run.id, workflowName, bJobs, options.customRates, {
        excludeIncompleteJobs: true,
      });
      if (summary.jobs.length > 0) {
        baselineSummaries.push(summary);
      }
    }

    const baseline = computeBaselineComparison(
      currentRun,
      baselineSummaries,
      baseBranch,
      baselineSource
    );
    const monthlyProjection = await resolveMonthlyProjection({
      actionsApi: options.actionsApi,
      owner: options.owner,
      repo: options.repo,
      workflowId,
      currentRun,
      baseline,
      enableMonthlyProjection: options.enableMonthlyProjection,
      monthlyRunsEstimate: options.monthlyRunsEstimate,
      projectionWindowDays: options.projectionWindowDays,
      nowMs: options.nowMs,
      notes,
    });
    return { currentRun, baseline, monthlyProjection, notes };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    notes.push(
      `CI workflow metrics could not be fetched (${message}). Ensure \`actions: read\` permission is granted.`
    );
    return { currentRun: null, baseline: null, monthlyProjection: null, notes };
  }
}
