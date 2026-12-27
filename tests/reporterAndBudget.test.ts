import { describe, expect, it } from 'vitest';
import { evaluateBudgetGates } from '../src/budget';
import { renderMarkdownReport, STICKY_COMMENT_MARKER } from '../src/reporter';
import { GuardReport } from '../src/types';

describe('budget and reporter', () => {
  it('flags exceeded duration, cost, and high-severity bloat budgets and renders total + wall-clock rows', () => {
    const ci = {
      currentRun: {
        runId: 123,
        workflowName: 'CI',
        totalDurationSec: 240,
        wallClockDurationSec: 150,
        totalBilledMinutes: 5,
        totalEstimatedCostUsd: 0.4,
        excludedInProgressJobs: 0,
        jobs: [
          {
            id: 1,
            name: 'test | macOS',
            runnerLabel: 'macos-15',
            durationSec: 240,
            billedMinutes: 5,
            ratePerMinUsd: 0.08,
            estimatedCostUsd: 0.4,
            conclusion: 'success',
          },
        ],
      },
      baseline: {
        baseBranch: 'main',
        source: 'base-branch' as const,
        sampleCount: 5,
        avgDurationSec: 120,
        avgWallClockSec: 100,
        avgBilledMinutes: 2,
        avgCostUsd: 0.16,
        durationDeltaSec: 120,
        durationDeltaPct: 100,
        wallClockDeltaSec: 50,
        billedMinutesDelta: 3,
        costDeltaUsd: 0.24,
      },
      monthlyProjection: {
        source: 'configured' as const,
        estimatedMonthlyRuns: 500,
        monthlyCostUsd: 200,
        monthlyCostDeltaUsd: 120,
      },
      notes: [],
    };

    const bloat = {
      filesScanned: 2,
      testFilesChanged: 1,
      addedTestLines: 40,
      addedSourceLines: 10,
      testToSourceRatio: 4,
      findings: [
        {
          ruleId: 'hardcoded-sleep' as const,
          severity: 'high' as const,
          file: 'tests/a.test.ts',
          line: 12,
          message: 'Hardcoded delay detected.',
          suggestion: 'Use fake timers.',
        },
      ],
    };

    const budget = evaluateBudgetGates(ci, bloat, {
      maxDurationIncreasePct: 30,
      maxCostUsd: 0.25,
      maxBloatFindings: 0,
    });

    expect(budget.exceeded).toBe(true);
    expect(budget.violations).toHaveLength(3);

    const report: GuardReport = {
      ci,
      tests: {
        filesParsed: ['reports/junit.xml'],
        totalTests: 42,
        failedTests: 0,
        skippedTests: 1,
        totalDurationMs: 4200,
        slowTestsCount: 1,
        slowTestThresholdMs: 2000,
        slowestTests: [
          {
            name: 'slow_case',
            suite: 'suite_a',
            durationMs: 2600,
            status: 'passed',
          },
        ],
      },
      bloat,
      budget,
      generatedAtIso: '2026-12-19T00:00:00Z',
    };

    const md = renderMarkdownReport(report);
    expect(md).toContain(STICKY_COMMENT_MARKER);
    expect(md).toContain('Budget Gate Exceeded');
    expect(md).toContain('Total Job Compute');
    expect(md).toContain('Wall-Clock Duration');
    expect(md).toContain('Projected Monthly Cost');
    expect(md).toContain('+$120.00 / mo');
    expect(md).toContain('~500 runs/mo (configured)');
    expect(md).toContain('test \\| macOS'); // escaped pipe
    expect(md).toContain('slow_case');
    expect(md).toContain('hardcoded-sleep');
  });

  it('shows Test Failures Detected instead of Healthy when failedTests > 0', () => {
    const report: GuardReport = {
      ci: { currentRun: null, baseline: null, notes: [] },
      tests: {
        filesParsed: ['reports/junit.xml'],
        totalTests: 10,
        failedTests: 2,
        skippedTests: 0,
        totalDurationMs: 500,
        slowTestsCount: 0,
        slowTestThresholdMs: 2000,
        slowestTests: [
          { name: 'broken_test', suite: 'auth', durationMs: 50, status: 'failed' },
        ],
      },
      bloat: null,
      budget: { exceeded: false, violations: [] },
      generatedAtIso: '2026-12-19T00:00:00Z',
    };

    const md = renderMarkdownReport(report);
    expect(md).toContain('❌ Test Failures Detected');
    expect(md).not.toContain('✅ Healthy');
    expect(md).toContain('2 test(s) failed');
  });
});
