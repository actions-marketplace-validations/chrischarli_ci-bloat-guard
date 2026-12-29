import { describe, expect, it, vi } from 'vitest';
import {
  ActionsApiClient,
  analyzeCiRunAndBaseline,
  computeBaselineComparison,
  computeMonthlyCostProjectionFromEstimate,
  computeMonthlyCostProjectionFromHistory,
  computeRunCostSummary,
} from '../src/ciMetrics';
import { RawWorkflowJob } from '../src/types';

function makeJob(overrides: Partial<RawWorkflowJob>): RawWorkflowJob {
  return {
    id: 1,
    name: 'test',
    status: 'completed',
    conclusion: 'success',
    started_at: '2026-01-01T00:00:00Z',
    completed_at: '2026-01-01T00:01:05Z', // 65s -> 2 billed min
    labels: ['ubuntu-latest'],
    ...overrides,
  };
}

describe('ciMetrics', () => {
  it('computes per-job ceiling billing, total compute, and wall-clock span for parallel jobs', () => {
    const summary = computeRunCostSummary(100, 'CI', [
      makeJob({
        id: 1,
        name: 'unit',
        labels: ['ubuntu-latest'],
        started_at: '2026-01-01T00:00:00Z',
        completed_at: '2026-01-01T00:01:05Z', // 65s -> 2m -> $0.016
      }),
      makeJob({
        id: 2,
        name: 'macos-build',
        labels: ['macos-15'],
        started_at: '2026-01-01T00:00:00Z',
        completed_at: '2026-01-01T00:02:10Z', // 130s -> 3m -> $0.24
      }),
      makeJob({
        id: 3,
        name: 'skipped-job',
        conclusion: 'skipped',
        started_at: null,
        completed_at: null,
      }),
    ]);

    expect(summary.jobs).toHaveLength(2);
    expect(summary.totalDurationSec).toBe(195);
    expect(summary.wallClockDurationSec).toBe(130); // parallel overlap: 00:00:00 -> 00:02:10
    expect(summary.totalBilledMinutes).toBe(5);
    expect(summary.totalEstimatedCostUsd).toBe(0.256);
    expect(summary.jobs[0].name).toBe('macos-build');
  });

  it('excludes in-progress jobs regardless of job display name when excludeIncompleteJobs is true', () => {
    const summary = computeRunCostSummary(
      101,
      'CI',
      [
        makeJob({
          id: 1,
          name: 'Typecheck, Test & Bundle', // display name != job_id "verify"
          status: 'in_progress',
          conclusion: null,
          started_at: '2026-01-01T00:00:00Z',
          completed_at: null,
        }),
      ],
      {},
      { excludeIncompleteJobs: true, excludeJobName: 'verify' }
    );

    expect(summary.jobs).toHaveLength(0);
    expect(summary.totalDurationSec).toBe(0);
    expect(summary.excludedInProgressJobs).toBe(1);
  });

  it('computes baseline deltas accurately including wall-clock delta', () => {
    const base1 = computeRunCostSummary(1, 'CI', [
      makeJob({ started_at: '2026-01-01T00:00:00Z', completed_at: '2026-01-01T00:01:40Z' }), // 100s
    ]);
    const base2 = computeRunCostSummary(2, 'CI', [
      makeJob({ started_at: '2026-01-01T00:00:00Z', completed_at: '2026-01-01T00:01:40Z' }), // 100s
    ]);
    const current = computeRunCostSummary(3, 'CI', [
      makeJob({ started_at: '2026-01-01T00:00:00Z', completed_at: '2026-01-01T00:02:30Z' }), // 150s
    ]);

    const diff = computeBaselineComparison(current, [base1, base2], 'main');
    expect(diff).not.toBeNull();
    expect(diff?.avgDurationSec).toBe(100);
    expect(diff?.durationDeltaSec).toBe(50);
    expect(diff?.durationDeltaPct).toBe(50);
    expect(diff?.wallClockDeltaSec).toBe(50);
    expect(diff?.billedMinutesDelta).toBe(1);
    expect(diff?.costDeltaUsd).toBe(0.008);
  });

  it('skips baseline comparison in pull_request mode when no sibling jobs have completed yet', async () => {
    const mockApi: ActionsApiClient = {
      async getWorkflowRun() {
        return { data: { id: 60, name: 'CI', workflow_id: 999, head_branch: 'feat/test' } };
      },
      async listJobsForWorkflowRun() {
        return {
          data: {
            jobs: [
              makeJob({
                id: 601,
                name: 'Typecheck, Test & Bundle',
                status: 'in_progress',
                conclusion: null,
                completed_at: null,
              }),
            ],
          },
        };
      },
      async listWorkflowRuns() {
        throw new Error('should not fetch baseline runs when 0 completed jobs exist');
      },
      async listWorkflowRunsForRepo() {
        return { data: { workflow_runs: [] } };
      },
    };

    const result = await analyzeCiRunAndBaseline({
      actionsApi: mockApi,
      owner: 'acme',
      repo: 'demo',
      targetRunId: 60,
      baseBranch: 'main',
      baselineRunsCount: 5,
      customRates: {},
      isPullRequestMode: true,
      currentJobName: 'verify',
    });

    expect(result.currentRun?.jobs).toHaveLength(0);
    expect(result.baseline).toBeNull();
    expect(result.notes[0]).toContain('No completed sibling jobs found yet');
  });

  it('analyzes completed sibling jobs and base-branch runs through ActionsApiClient', async () => {
    const mockApi: ActionsApiClient = {
      async getWorkflowRun() {
        return { data: { id: 50, name: 'CI', workflow_id: 999, head_branch: 'feat/ai-tests' } };
      },
      async listJobsForWorkflowRun({ run_id }) {
        if (run_id === 50) {
          return {
            data: {
              jobs: [
                makeJob({
                  id: 501,
                  name: 'Typecheck, Test & Bundle',
                  started_at: '2026-01-02T00:00:00Z',
                  completed_at: '2026-01-02T00:03:00Z', // 180s
                }),
                makeJob({
                  id: 502,
                  name: 'Dogfood CI Bloat Guard',
                  status: 'in_progress',
                  conclusion: null,
                  started_at: '2026-01-02T00:03:01Z',
                  completed_at: null,
                }),
              ],
            },
          };
        }
        return {
          data: {
            jobs: [
              makeJob({
                id: 101,
                started_at: '2026-01-01T00:00:00Z',
                completed_at: '2026-01-01T00:01:30Z', // 90s
              }),
            ],
          },
        };
      },
      async listWorkflowRuns() {
        return {
          data: {
            workflow_runs: [
              { id: 49, name: 'CI', workflow_id: 999, conclusion: 'success', head_branch: 'main' },
              { id: 48, name: 'CI', workflow_id: 999, conclusion: 'failure', head_branch: 'main' },
              { id: 47, name: 'CI', workflow_id: 999, conclusion: 'success', head_branch: 'main' },
            ],
          },
        };
      },
      async listWorkflowRunsForRepo() {
        return { data: { workflow_runs: [] } };
      },
    };

    const result = await analyzeCiRunAndBaseline({
      actionsApi: mockApi,
      owner: 'acme',
      repo: 'demo',
      targetRunId: 50,
      baseBranch: 'main',
      baselineRunsCount: 5,
      customRates: {},
      isPullRequestMode: true,
      currentJobName: 'dogfood-guard',
    });

    expect(result.currentRun?.jobs).toHaveLength(1);
    expect(result.currentRun?.totalDurationSec).toBe(180);
    expect(result.baseline?.source).toBe('base-branch');
    expect(result.baseline?.sampleCount).toBe(2);
    expect(result.baseline?.durationDeltaPct).toBe(100);
  });

  it('paginates workflow jobs beyond 100 and falls back to recent PR runs for PR-only workflows', async () => {
    const page1Jobs = Array.from({ length: 100 }, (_, i) =>
      makeJob({
        id: i + 1,
        name: `matrix-${i + 1}`,
        started_at: '2026-01-02T00:00:00Z',
        completed_at: '2026-01-02T00:00:10Z', // 10s each
      })
    );
    const page2Jobs = [
      makeJob({
        id: 101,
        name: 'matrix-101',
        started_at: '2026-01-02T00:00:00Z',
        completed_at: '2026-01-02T00:00:10Z',
      }),
    ];

    const mockApi: ActionsApiClient = {
      async getWorkflowRun() {
        return { data: { id: 80, name: 'PR Check', workflow_id: 777, head_branch: 'feat/pr' } };
      },
      async listJobsForWorkflowRun({ run_id, page = 1 }) {
        if (run_id === 80) {
          return {
            data: {
              total_count: 101,
              jobs: page === 1 ? page1Jobs : page2Jobs,
            },
          };
        }
        return {
          data: {
            total_count: 1,
            jobs: [
              makeJob({
                id: 901,
                started_at: '2026-01-01T00:00:00Z',
                completed_at: '2026-01-01T00:08:20Z', // 500s
              }),
            ],
          },
        };
      },
      async listWorkflowRuns({ branch, event }) {
        if (branch === 'main') {
          return { data: { workflow_runs: [] } }; // PR-only workflow has no main runs
        }
        if (event === 'pull_request') {
          return {
            data: {
              workflow_runs: [
                { id: 79, name: 'PR Check', workflow_id: 777, conclusion: 'success', head_branch: 'old-pr' },
              ],
            },
          };
        }
        return { data: { workflow_runs: [] } };
      },
      async listWorkflowRunsForRepo() {
        return { data: { workflow_runs: [] } };
      },
    };

    const result = await analyzeCiRunAndBaseline({
      actionsApi: mockApi,
      owner: 'acme',
      repo: 'mono',
      targetRunId: 80,
      baseBranch: 'main',
      baselineRunsCount: 5,
      customRates: {},
    });

    expect(result.currentRun?.jobs).toHaveLength(101);
    expect(result.currentRun?.totalDurationSec).toBe(1010);
    expect(result.baseline?.source).toBe('recent-prs');
    expect(result.baseline?.sampleCount).toBe(1);
    expect(result.notes.some((n) => n.includes('fallback baseline'))).toBe(true);
  });

  it('computes monthly cost projection from explicit monthly-runs-estimate with zero extra API calls', async () => {
    const listWorkflowRuns = vi.fn(async () => ({
      data: {
        workflow_runs: [
          { id: 49, name: 'CI', workflow_id: 999, conclusion: 'success', head_branch: 'main' },
        ],
      },
    }));

    const mockApi: ActionsApiClient = {
      async getWorkflowRun() {
        return { data: { id: 50, name: 'CI', workflow_id: 999, head_branch: 'feat/test' } };
      },
      async listJobsForWorkflowRun({ run_id }) {
        return {
          data: {
            jobs: [
              makeJob({
                id: run_id * 10,
                started_at: '2026-01-01T00:00:00Z',
                completed_at: run_id === 50 ? '2026-01-01T00:02:10Z' : '2026-01-01T00:01:10Z',
                labels: ['ubuntu-latest'], // 3m ($0.024) vs 2m ($0.016) => +$0.008 delta
              }),
            ],
          },
        };
      },
      listWorkflowRuns,
      async listWorkflowRunsForRepo() {
        return { data: { workflow_runs: [] } };
      },
    };

    const result = await analyzeCiRunAndBaseline({
      actionsApi: mockApi,
      owner: 'acme',
      repo: 'demo',
      targetRunId: 50,
      baseBranch: 'main',
      baselineRunsCount: 5,
      customRates: {},
      monthlyRunsEstimate: 1500,
    });

    // Only 1 listWorkflowRuns call for base-branch baseline; 0 extra calls for cadence lookup
    expect(listWorkflowRuns).toHaveBeenCalledTimes(1);
    expect(result.monthlyProjection).toEqual({
      source: 'configured',
      estimatedMonthlyRuns: 1500,
      monthlyCostUsd: 36,
      monthlyCostDeltaUsd: 12,
    });
  });

  it('makes zero extra API calls when monthly projection is disabled', async () => {
    const listWorkflowRuns = vi.fn(async () => ({
      data: {
        workflow_runs: [
          { id: 49, name: 'CI', workflow_id: 999, conclusion: 'success', head_branch: 'main' },
        ],
      },
    }));

    const mockApi: ActionsApiClient = {
      async getWorkflowRun() {
        return { data: { id: 50, name: 'CI', workflow_id: 999, head_branch: 'feat/test' } };
      },
      async listJobsForWorkflowRun() {
        return { data: { jobs: [makeJob({})] } };
      },
      listWorkflowRuns,
      async listWorkflowRunsForRepo() {
        return { data: { workflow_runs: [] } };
      },
    };

    const result = await analyzeCiRunAndBaseline({
      actionsApi: mockApi,
      owner: 'acme',
      repo: 'demo',
      targetRunId: 50,
      baseBranch: 'main',
      baselineRunsCount: 5,
      customRates: {},
      enableMonthlyProjection: false,
      monthlyRunsEstimate: 0,
    });

    expect(listWorkflowRuns).toHaveBeenCalledTimes(1);
    expect(listWorkflowRuns).toHaveBeenCalledWith(
      expect.objectContaining({ branch: 'main', event: 'push', status: 'completed' })
    );
    expect(result.monthlyProjection).toBeNull();
  });

  it('handles short run history (< 7 days) conservatively and projects full 30-day cadence accurately', () => {
    const current = computeRunCostSummary(10, 'CI', [
      makeJob({
        started_at: '2026-01-10T00:00:00Z',
        completed_at: '2026-01-10T00:02:10Z', // 3m = $0.024
      }),
    ]);
    const base = computeRunCostSummary(9, 'CI', [
      makeJob({
        started_at: '2026-01-09T00:00:00Z',
        completed_at: '2026-01-09T00:01:10Z', // 2m = $0.016
      }),
    ]);
    const baseline = computeBaselineComparison(current, [base], 'main');
    const nowMs = Date.parse('2026-01-10T12:00:00Z');

    // Short history: 14 runs over only 2 days -> conservative 7-day floor => 60 runs/mo
    const shortProj = computeMonthlyCostProjectionFromHistory({
      currentRun: current,
      baseline,
      runTimestampsIso: Array.from({ length: 14 }, (_, i) =>
        new Date(nowMs - (i / 7) * 86_400_000).toISOString()
      ),
      totalCountInWindow: 14,
      windowDays: 30,
      nowMs,
    });

    expect(shortProj?.shortHistory).toBe(true);
    expect(shortProj?.estimatedMonthlyRuns).toBe(60);
    expect(shortProj?.monthlyCostDeltaUsd).toBe(0.48);

    // High-volume repo: 1500 total_count across 30 days (exceeds 100-item single page)
    const highVolProj = computeMonthlyCostProjectionFromHistory({
      currentRun: current,
      baseline,
      runTimestampsIso: ['2026-01-10T11:00:00Z', '2026-01-10T10:00:00Z'],
      totalCountInWindow: 1500,
      windowDays: 30,
      nowMs,
    });

    expect(highVolProj?.shortHistory).toBe(false);
    expect(highVolProj?.observedDays).toBe(30);
    expect(highVolProj?.estimatedMonthlyRuns).toBe(1500);
    expect(highVolProj?.monthlyCostDeltaUsd).toBe(12);

    // Explicit estimate helper rejects non-positive values
    expect(computeMonthlyCostProjectionFromEstimate(current, baseline, 0)).toBeNull();
  });

  it('auto-projects monthly cost via listWorkflowRuns created filter when enableMonthlyProjection is true', async () => {
    const nowMs = Date.parse('2026-01-31T00:00:00Z');
    const listWorkflowRuns = vi.fn(async ({ created }: { created?: string }) => {
      if (created) {
        return {
          data: {
            total_count: 10,
            workflow_runs: [
              {
                id: 41,
                name: 'CI',
                workflow_id: 999,
                conclusion: 'success',
                head_branch: 'main',
                created_at: '2026-01-29T00:00:00Z', // 2 days ago (< 7d short history)
              },
            ],
          },
        };
      }
      return {
        data: {
          workflow_runs: [
            { id: 49, name: 'CI', workflow_id: 999, conclusion: 'success', head_branch: 'main' },
          ],
        },
      };
    });

    const mockApi: ActionsApiClient = {
      async getWorkflowRun() {
        return { data: { id: 50, name: 'CI', workflow_id: 999, head_branch: 'feat/test' } };
      },
      async listJobsForWorkflowRun({ run_id }) {
        return {
          data: {
            jobs: [
              makeJob({
                id: run_id * 10,
                started_at: '2026-01-31T00:00:00Z',
                completed_at: run_id === 50 ? '2026-01-31T00:02:10Z' : '2026-01-31T00:01:10Z',
              }),
            ],
          },
        };
      },
      listWorkflowRuns,
      async listWorkflowRunsForRepo() {
        return { data: { workflow_runs: [] } };
      },
    };

    const result = await analyzeCiRunAndBaseline({
      actionsApi: mockApi,
      owner: 'acme',
      repo: 'demo',
      targetRunId: 50,
      baseBranch: 'main',
      baselineRunsCount: 5,
      customRates: {},
      enableMonthlyProjection: true,
      projectionWindowDays: 30,
      nowMs,
    });

    expect(listWorkflowRuns).toHaveBeenCalledWith(
      expect.objectContaining({ created: '>=2026-01-01', per_page: 100 })
    );
    expect(result.monthlyProjection?.source).toBe('workflow-history');
    expect(result.monthlyProjection?.shortHistory).toBe(true);
    expect(result.notes.some((n) => n.includes('short workflow history'))).toBe(true);
  });
});
