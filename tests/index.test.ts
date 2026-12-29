import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  emitBloatAnnotations,
  fetchPrDiffFiles,
  readConfigFromInputs,
  upsertPrComment,
} from '../src/index';
import { STICKY_COMMENT_MARKER } from '../src/reporter';

const SHA_A = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const SHA_B = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
const SHA_C = 'cccccccccccccccccccccccccccccccccccccccc';

describe('index helpers', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it('readConfigFromInputs preserves brace globs and monthly projection settings', () => {
    process.env['INPUT_IGNORE-PATHS'] = 'e2e/**,tests/{old,new}/**\n**/*.generated.test.ts';
    process.env['INPUT_DISABLED-RULES'] = 'hardcoded-sleep,duplicate-test-block';
    process.env['INPUT_TEST-REPORT-PATHS'] = 'reports/*.{xml,json},junit.xml';
    process.env['INPUT_BASELINE-RUNS'] = '3';
    process.env['INPUT_TEST-FILE-PATTERNS'] = 'qa/**/*.{ts,js},it/**/*.js\nfeature_tests/**';
    process.env['INPUT_ENABLE-BLOAT-SCAN'] = 'true';
    process.env['INPUT_ENABLE-WORKFLOW-SCAN'] = 'false';
    process.env['INPUT_ENABLE-MONTHLY-PROJECTION'] = 'true';
    process.env['INPUT_MONTHLY-RUNS-ESTIMATE'] = '1500';
    process.env['INPUT_PROJECTION-WINDOW-DAYS'] = '3'; // clamped up to 7

    const config = readConfigFromInputs();
    expect(config.ignorePaths).toEqual(['e2e/**', 'tests/{old,new}/**', '**/*.generated.test.ts']);
    expect(config.disabledRules).toEqual(['hardcoded-sleep', 'duplicate-test-block']);
    expect(config.testReportPaths).toEqual(['reports/*.{xml,json}', 'junit.xml']);
    expect(config.baselineRuns).toBe(3);
    expect(config.testFilePatterns).toEqual(['qa/**/*.{ts,js}', 'it/**/*.js', 'feature_tests/**']);
    expect(config.enableBloatScan).toBe(true);
    expect(config.enableWorkflowScan).toBe(false);
    expect(config.enableMonthlyProjection).toBe(true);
    expect(config.monthlyRunsEstimate).toBe(1500);
    expect(config.projectionWindowDays).toBe(7);
  });

  it('fetchPrDiffFiles batches fixture sizes via GraphQL byteSize without downloading blob contents', async () => {
    const graphql = vi.fn().mockResolvedValue({
      repository: {
        f0: { byteSize: 256 * 1024 },
      },
    });
    const getBlob = vi.fn();
    const paginate = vi.fn().mockResolvedValue([
      {
        filename: 'tests/__snapshots__/huge.snap',
        status: 'modified',
        additions: 2,
        deletions: 1,
        patch: '@@ -1,1 +1,2 @@\n+minor tweak',
        sha: SHA_A,
      },
      {
        filename: 'src/app.ts',
        status: 'modified',
        additions: 5,
        deletions: 0,
        patch: '@@ -1,0 +1,5 @@\n+export const x = 1;',
        sha: SHA_B,
      },
      {
        filename: 'tests/fixtures/deleted.json',
        status: 'removed',
        additions: 0,
        deletions: 100,
        sha: SHA_C,
      },
    ]);

    const fakeOctokit = {
      graphql,
      paginate,
      rest: {
        pulls: { listFiles: vi.fn() },
        git: { getBlob },
      },
    } as unknown as Parameters<typeof fetchPrDiffFiles>[0];

    const files = await fetchPrDiffFiles(fakeOctokit, 'acme', 'repo', 42);
    expect(graphql).toHaveBeenCalledTimes(1);
    expect(getBlob).not.toHaveBeenCalled();
    expect(files[0].sizeBytes).toBe(256 * 1024);
    expect(files[1].sizeBytes).toBeUndefined();
    expect(files[2].sizeBytes).toBeUndefined();
  });

  it('fetchPrDiffFiles falls back to REST getBlob when GraphQL fails', async () => {
    const graphql = vi.fn().mockRejectedValue(new Error('GraphQL unavailable'));
    const getBlob = vi.fn().mockResolvedValue({ data: { size: 150 * 1024 } });
    const paginate = vi.fn().mockResolvedValue([
      {
        filename: 'tests/fixtures/big.json',
        status: 'added',
        additions: 10,
        deletions: 0,
        sha: SHA_A,
      },
    ]);

    const fakeOctokit = {
      graphql,
      paginate,
      rest: {
        pulls: { listFiles: vi.fn() },
        git: { getBlob },
      },
    } as unknown as Parameters<typeof fetchPrDiffFiles>[0];

    const files = await fetchPrDiffFiles(fakeOctokit, 'acme', 'repo', 42);
    expect(graphql).toHaveBeenCalledTimes(1);
    expect(getBlob).toHaveBeenCalledTimes(1);
    expect(files[0].sizeBytes).toBe(150 * 1024);
  });

  it('upsertPrComment updates existing bot sticky comment and ignores human comments quoting the marker', async () => {
    const updateComment = vi.fn().mockResolvedValue({});
    const createComment = vi.fn().mockResolvedValue({ data: { id: 99 } });
    const paginate = vi.fn().mockResolvedValue([
      { id: 10, user: { type: 'User', login: 'alice' }, body: 'unrelated comment' },
      { id: 15, user: { type: 'User', login: 'bob' }, body: `quoting ${STICKY_COMMENT_MARKER}` },
      { id: 20, user: { type: 'Bot', login: 'github-actions[bot]' }, body: `${STICKY_COMMENT_MARKER}\nold body` },
    ]);

    const fakeOctokit = {
      paginate,
      rest: {
        issues: { listComments: vi.fn(), updateComment, createComment },
      },
    } as unknown as Parameters<typeof upsertPrComment>[0];

    await upsertPrComment(fakeOctokit, 'acme', 'repo', 7, `${STICKY_COMMENT_MARKER}\nnew body`);
    expect(updateComment).toHaveBeenCalledWith({
      owner: 'acme',
      repo: 'repo',
      comment_id: 20,
      body: `${STICKY_COMMENT_MARKER}\nnew body`,
    });
    expect(createComment).not.toHaveBeenCalled();

    // If only a human comment contains the marker, create a new comment instead of editing theirs
    const paginateHumanOnly = vi.fn().mockResolvedValue([
      { id: 30, user: { type: 'User', login: 'bob' }, body: `quoting ${STICKY_COMMENT_MARKER}` },
    ]);
    const fakeOctokit2 = {
      paginate: paginateHumanOnly,
      rest: {
        issues: { listComments: vi.fn(), updateComment: vi.fn(), createComment },
      },
    } as unknown as Parameters<typeof upsertPrComment>[0];

    await upsertPrComment(fakeOctokit2, 'acme', 'repo', 7, `${STICKY_COMMENT_MARKER}\nfresh body`);
    expect(createComment).toHaveBeenCalledTimes(1);
  });

  it('emitBloatAnnotations emits inline warnings for file findings and notices for PR-wide findings', () => {
    const warnSpy = vi.fn();
    const noticeSpy = vi.fn();

    emitBloatAnnotations(
      [
        {
          ruleId: 'hardcoded-sleep',
          severity: 'high',
          file: 'tests/app.test.ts',
          line: 42,
          message: 'Hardcoded delay detected.',
          suggestion: 'Use fake timers.',
        },
        {
          ruleId: 'test-to-source-ratio',
          severity: 'low',
          file: '(PR-wide)',
          message: 'High test-to-source ratio.',
          suggestion: 'Trim redundant boilerplate.',
        },
        {
          ruleId: 'unmocked-network',
          severity: 'high',
          file: 'tests/net.test.ts',
          line: 10,
          message: 'External fetch call.',
          suggestion: 'Mock it.',
        },
      ],
      2,
      { warning: warnSpy, notice: noticeSpy }
    );

    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy).toHaveBeenCalledWith('Hardcoded delay detected. Use fake timers.', {
      title: 'CI Bloat Guard (hardcoded-sleep)',
      file: 'tests/app.test.ts',
      startLine: 42,
    });
    expect(noticeSpy).toHaveBeenCalledTimes(1);
    expect(noticeSpy).toHaveBeenCalledWith(
      'High test-to-source ratio. Trim redundant boilerplate.',
      { title: 'CI Bloat Guard (test-to-source-ratio)' }
    );
  });
});
