export type ExecutionMode = 'auto' | 'pull_request' | 'workflow_run';

export type FindingSeverity = 'high' | 'medium' | 'low';

export type BloatRuleId =
  | 'hardcoded-sleep'
  | 'unmocked-network'
  | 'oversized-fixture'
  | 'duplicate-test-block'
  | 'test-to-source-ratio'
  | 'assertionless-test'
  | 'workflow-expensive-runner'
  | 'workflow-matrix-expansion'
  | 'workflow-removed-concurrency'
  | 'workflow-removed-cache';

export interface GuardConfig {
  githubToken: string;
  mode: ExecutionMode;
  workflowName: string;
  baseBranch: string;
  baselineRuns: number;
  testReportPaths: string[];
  slowTestThresholdMs: number;
  topSlowTests: number;
  enableBloatScan: boolean;
  testFilePatterns: string[];
  enableWorkflowScan: boolean;
  ignorePaths: string[];
  disabledRules: string[];
  maxFixtureKb: number;
  maxTestToSrcRatio: number;
  minTestLinesForRatio: number;
  maxDurationIncreasePct: number;
  maxCostUsd: number;
  maxBloatFindings: number;
  failOnBudgetExceeded: boolean;
  postComment: boolean;
  writeJobSummary: boolean;
  runnerRates: Record<string, number>;
  enableMonthlyProjection: boolean;
  monthlyRunsEstimate: number;
  projectionWindowDays: number;
}

export interface RawWorkflowJob {
  id: number;
  name: string;
  status: string;
  conclusion: string | null;
  started_at: string | null;
  completed_at: string | null;
  labels: string[];
  runner_name?: string | null;
}

export interface JobMetric {
  id: number;
  name: string;
  runnerLabel: string;
  durationSec: number;
  billedMinutes: number;
  ratePerMinUsd: number;
  estimatedCostUsd: number;
  conclusion: string | null;
}

export interface RunCostSummary {
  runId: number;
  workflowName: string;
  totalDurationSec: number;
  wallClockDurationSec: number;
  totalBilledMinutes: number;
  totalEstimatedCostUsd: number;
  excludedInProgressJobs: number;
  jobs: JobMetric[];
}

export interface BaselineComparison {
  baseBranch: string;
  source: 'base-branch' | 'recent-prs';
  sampleCount: number;
  avgDurationSec: number;
  avgWallClockSec: number;
  avgBilledMinutes: number;
  avgCostUsd: number;
  durationDeltaSec: number;
  durationDeltaPct: number;
  wallClockDeltaSec: number;
  billedMinutesDelta: number;
  costDeltaUsd: number;
}

export interface MonthlyCostProjection {
  source: 'configured' | 'workflow-history';
  estimatedMonthlyRuns: number;
  monthlyCostUsd: number;
  monthlyCostDeltaUsd: number | null;
  sampleRuns?: number;
  observedDays?: number;
  shortHistory?: boolean;
}

export interface CiAnalysisResult {
  currentRun: RunCostSummary | null;
  baseline: BaselineComparison | null;
  monthlyProjection?: MonthlyCostProjection | null;
  notes: string[];
}

export interface TestCaseMetric {
  name: string;
  suite: string;
  file?: string;
  durationMs: number;
  status: 'passed' | 'failed' | 'skipped';
}

export interface TestReportSummary {
  filesParsed: string[];
  totalTests: number;
  failedTests: number;
  skippedTests: number;
  totalDurationMs: number;
  slowTestsCount: number;
  slowTestThresholdMs: number;
  slowestTests: TestCaseMetric[];
}

export interface PullRequestDiffFile {
  filename: string;
  status: string;
  additions: number;
  deletions: number;
  patch?: string;
  sizeBytes?: number;
}

export interface BloatFinding {
  ruleId: BloatRuleId;
  severity: FindingSeverity;
  file: string;
  line?: number;
  message: string;
  suggestion: string;
  snippet?: string;
}

export interface BloatScanResult {
  filesScanned: number;
  testFilesChanged: number;
  addedTestLines: number;
  addedSourceLines: number;
  testToSourceRatio: number | null;
  findings: BloatFinding[];
}

export interface BudgetViolation {
  gate: 'duration-increase' | 'max-cost' | 'bloat-findings';
  message: string;
}

export interface BudgetEvaluation {
  exceeded: boolean;
  violations: BudgetViolation[];
}

export interface GuardReport {
  ci: CiAnalysisResult;
  tests: TestReportSummary | null;
  bloat: BloatScanResult | null;
  budget: BudgetEvaluation;
  generatedAtIso: string;
}
