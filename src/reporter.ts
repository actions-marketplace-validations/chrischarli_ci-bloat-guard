import { GuardReport } from './types';

export const STICKY_COMMENT_MARKER = '<!-- ci-bloat-guard -->';

export function formatDurationSec(seconds: number): string {
  const abs = Math.abs(Math.round(seconds));
  const mins = Math.floor(abs / 60);
  const secs = abs % 60;
  const sign = seconds < 0 ? '-' : '';
  if (mins === 0) {
    return `${sign}${secs}s`;
  }
  return `${sign}${mins}m ${secs}s`;
}

export function formatDurationMs(ms: number): string {
  if (ms < 1000) {
    return `${Math.round(ms)}ms`;
  }
  return `${(ms / 1000).toFixed(2)}s`;
}

export function formatSignedDelta(value: number, suffix = ''): string {
  const sign = value > 0 ? '+' : '';
  return `${sign}${value}${suffix}`;
}

export function formatUsd(value: number, signed = false): string {
  const sign = signed && value > 0 ? '+' : value < 0 ? '-' : '';
  return `${sign}$${Math.abs(value).toFixed(4)}`;
}

export function formatMonthlyUsd(value: number, signed = false): string {
  const abs = Math.abs(value);
  const sign = signed && value > 0 ? '+' : value < 0 ? '-' : '';
  const decimals = abs === 0 || abs >= 0.01 ? 2 : 4;
  return `${sign}$${abs.toFixed(decimals)}`;
}

function escapeCell(input: string): string {
  return input.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
}

function severityBadge(severity: 'high' | 'medium' | 'low'): string {
  if (severity === 'high') {
    return '🔴 High';
  }
  if (severity === 'medium') {
    return '🟠 Medium';
  }
  return '🟡 Low';
}

export function renderMarkdownReport(report: GuardReport): string {
  const lines: string[] = [STICKY_COMMENT_MARKER];

  const highFindings =
    report.bloat?.findings.filter((f) => f.severity === 'high').length ?? 0;
  const mediumFindings =
    report.bloat?.findings.filter((f) => f.severity === 'medium').length ?? 0;
  const totalFindings = report.bloat?.findings.length ?? 0;
  const failedTests = report.tests?.failedTests ?? 0;

  let statusBadge = '✅ Healthy';
  if (report.budget.exceeded) {
    statusBadge = '🚨 Budget Gate Exceeded';
  } else if (failedTests > 0) {
    statusBadge = '❌ Test Failures Detected';
  } else if (
    highFindings > 0 ||
    mediumFindings > 0 ||
    (report.tests?.slowTestsCount ?? 0) > 0
  ) {
    statusBadge = '⚠️ Bloat / Slowness Warnings';
  }

  lines.push(`## 🛡️ CI Bloat Guard — ${statusBadge}`);
  lines.push('');

  // Budget violations callout
  if (report.budget.exceeded) {
    lines.push('> [!CAUTION]');
    lines.push('> **Budget gate exceeded:**');
    for (const v of report.budget.violations) {
      lines.push(`> - ${v.message}`);
    }
    lines.push('');
  }

  // Failed tests callout
  if (failedTests > 0) {
    lines.push('> [!WARNING]');
    lines.push(
      `> **${failedTests} test(s) failed** in the parsed test report(s). Fix failing tests before evaluating CI speedups.`
    );
    lines.push('');
  }

  // Executive KPI Summary Table
  const kpiRows: string[] = [];
  if (report.ci.currentRun && report.ci.currentRun.jobs.length > 0) {
    const run = report.ci.currentRun;
    const base = report.ci.baseline;

    const baseLabel =
      base?.source === 'recent-prs'
        ? 'recent PRs avg'
        : base
          ? `\`${base.baseBranch}\` avg`
          : '';

    const computeDeltaText = base
      ? `${formatSignedDelta(base.durationDeltaSec, 's')} (${formatSignedDelta(base.durationDeltaPct, '%')}) vs ${baseLabel} (${formatDurationSec(base.avgDurationSec)}, n=${base.sampleCount})`
      : 'Sum across completed jobs (no baseline yet)';

    const wallClockDeltaText = base
      ? `${formatSignedDelta(base.wallClockDeltaSec, 's')} vs ${baseLabel} (${formatDurationSec(base.avgWallClockSec)})`
      : 'Earliest start to latest completion';

    const billedDeltaText = base
      ? `${formatSignedDelta(base.billedMinutesDelta, ' min')} vs avg (${base.avgBilledMinutes} min)`
      : 'Rounded up per job';

    const costDeltaText = base
      ? `${formatUsd(base.costDeltaUsd, true)} vs avg (${formatUsd(base.avgCostUsd)})`
      : 'Standard runner estimate';

    kpiRows.push(
      `| **Total Job Compute** | \`${formatDurationSec(run.totalDurationSec)}\` | ${computeDeltaText} |`
    );
    kpiRows.push(
      `| **Wall-Clock Duration** | \`${formatDurationSec(run.wallClockDurationSec)}\` | ${wallClockDeltaText} |`
    );
    kpiRows.push(
      `| **Billable Minutes** | \`${run.totalBilledMinutes} min\` | ${billedDeltaText} |`
    );
    kpiRows.push(
      `| **Est. Compute Cost** | \`${formatUsd(run.totalEstimatedCostUsd)}\` | ${costDeltaText} |`
    );

    const proj = report.ci.monthlyProjection;
    if (proj) {
      const cadenceNote =
        proj.source === 'configured'
          ? `~${proj.estimatedMonthlyRuns} runs/mo (configured)`
          : proj.shortHistory
            ? `~${proj.estimatedMonthlyRuns} runs/mo (${proj.sampleRuns ?? 0} runs over ${proj.observedDays ?? 0}d, <7d floor)`
            : `~${proj.estimatedMonthlyRuns} runs/mo (${proj.sampleRuns ?? 0} runs over ${proj.observedDays ?? 30}d)`;

      if (proj.monthlyCostDeltaUsd !== null) {
        kpiRows.push(
          `| **Projected Monthly Cost** | \`${formatMonthlyUsd(proj.monthlyCostDeltaUsd, true)} / mo\` | Est. total \`${formatMonthlyUsd(proj.monthlyCostUsd)} / mo\` at ${cadenceNote} |`
        );
      } else {
        kpiRows.push(
          `| **Projected Monthly Cost** | \`${formatMonthlyUsd(proj.monthlyCostUsd)} / mo\` | Est. at ${cadenceNote} (no baseline delta yet) |`
        );
      }
    }
  }

  if (report.tests) {
    kpiRows.push(
      `| **Test Suite** | \`${report.tests.totalTests} tests\` (${formatDurationMs(report.tests.totalDurationMs)}) | ${report.tests.slowTestsCount} slow (>= ${formatDurationMs(report.tests.slowTestThresholdMs)}), ${report.tests.failedTests} failed |`
    );
  }

  if (report.bloat) {
    const ratioStr =
      report.bloat.testToSourceRatio !== null
        ? `test/src ratio: ${report.bloat.testToSourceRatio}x`
        : `${report.bloat.addedTestLines} test lines added`;
    const workflowFindings = report.bloat.findings.filter((f) =>
      f.ruleId.startsWith('workflow-')
    ).length;
    const workflowContext =
      workflowFindings > 0 ? `, ${workflowFindings} workflow cost risk(s)` : '';
    kpiRows.push(
      `| **Test & Workflow Bloat Scan** | \`${totalFindings} findings\` (${highFindings} high) | ${report.bloat.testFilesChanged} test file(s) changed, ${ratioStr}${workflowContext} |`
    );
  }

  if (kpiRows.length > 0) {
    lines.push('| Metric | Current PR | Delta / Context |');
    lines.push('| :--- | :--- | :--- |');
    lines.push(...kpiRows);
    lines.push('');
  }

  // CI Notes
  if (report.ci.notes.length > 0) {
    for (const note of report.ci.notes) {
      lines.push(`> ℹ️ ${note}`);
    }
    lines.push('');
  }

  // Job Breakdown
  if (report.ci.currentRun && report.ci.currentRun.jobs.length > 0) {
    lines.push('<details>');
    lines.push(
      `<summary><strong>Job Breakdown (${report.ci.currentRun.jobs.length} completed job${report.ci.currentRun.jobs.length === 1 ? '' : 's'} in "${escapeCell(report.ci.currentRun.workflowName)}")</strong></summary>`
    );
    lines.push('');
    lines.push('| Job | Runner | Duration | Billed Min | Est. Cost |');
    lines.push('| :--- | :--- | ---: | ---: | ---: |');
    for (const job of report.ci.currentRun.jobs) {
      lines.push(
        `| ${escapeCell(job.name)} | \`${escapeCell(job.runnerLabel)}\` | ${formatDurationSec(job.durationSec)} | ${job.billedMinutes} | ${formatUsd(job.estimatedCostUsd)} |`
      );
    }
    lines.push('');
    lines.push('</details>');
    lines.push('');
  }

  // Slowest Tests
  if (report.tests && report.tests.slowestTests.length > 0) {
    lines.push(
      `### 🐢 Slowest Tests (Top ${report.tests.slowestTests.length} from ${report.tests.filesParsed.length} report file${report.tests.filesParsed.length === 1 ? '' : 's'})`
    );
    lines.push('');
    lines.push('| Test | Suite | Duration | Status |');
    lines.push('| :--- | :--- | ---: | :--- |');
    for (const tc of report.tests.slowestTests) {
      const slowFlag = tc.durationMs >= report.tests.slowTestThresholdMs ? ' 🐢' : '';
      const statusIcon =
        tc.status === 'failed' ? '❌ failed' : tc.status === 'skipped' ? '⏭️ skipped' : '✅ passed';
      lines.push(
        `| \`${escapeCell(tc.name)}\`${slowFlag} | ${escapeCell(tc.suite)} | ${formatDurationMs(tc.durationMs)} | ${statusIcon} |`
      );
    }
    lines.push('');
  }

  // Test & Workflow Bloat Findings
  if (report.bloat) {
    if (report.bloat.findings.length > 0) {
      lines.push('### 🔍 Test & Workflow Bloat Findings');
      lines.push('');
      lines.push('| Severity | Rule | Location | Details & Recommendation |');
      lines.push('| :--- | :--- | :--- | :--- |');
      for (const f of report.bloat.findings) {
        const loc = f.line ? `\`${escapeCell(f.file)}:${f.line}\`` : `\`${escapeCell(f.file)}\``;
        lines.push(
          `| ${severityBadge(f.severity)} | \`${f.ruleId}\` | ${loc} | ${escapeCell(f.message)} *Fix:* ${escapeCell(f.suggestion)} |`
        );
      }
      lines.push('');
    } else {
      lines.push('### 🔍 Test & Workflow Bloat Findings');
      lines.push('');
      lines.push(
        `No test or workflow bloat anti-patterns detected across ${report.bloat.filesScanned} changed file(s).`
      );
      lines.push('');
    }
  }

  lines.push(
    `<sub>Generated by <strong>ci-bloat-guard</strong> • Rates are estimated from GitHub standard runner tiers (public repos have free standard minutes).</sub>`
  );

  return lines.join('\n');
}
