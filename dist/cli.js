#!/usr/bin/env node
"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/cli.ts
var cli_exports = {};
__export(cli_exports, {
  collectUntrackedDiffFiles: () => collectUntrackedDiffFiles,
  runCli: () => runCli
});
module.exports = __toCommonJS(cli_exports);
var import_node_child_process = require("node:child_process");
var import_node_fs3 = require("node:fs");
var import_node_path3 = require("node:path");

// src/bloatScanner.ts
var import_node_fs = require("node:fs");
var import_node_path = require("node:path");

// src/pathGlobs.ts
function expandBraces(pattern) {
  const start = pattern.indexOf("{");
  if (start === -1) {
    return [pattern];
  }
  let depth = 0;
  let end = -1;
  const options = [];
  let optionStart = start + 1;
  for (let i = start; i < pattern.length; i += 1) {
    const ch = pattern[i];
    if (ch === "{") {
      depth += 1;
    } else if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        options.push(pattern.slice(optionStart, i));
        end = i;
        break;
      }
    } else if (ch === "," && depth === 1) {
      options.push(pattern.slice(optionStart, i));
      optionStart = i + 1;
    }
  }
  if (end === -1 || options.length === 0) {
    return [pattern];
  }
  const prefix = pattern.slice(0, start);
  const suffix = pattern.slice(end + 1);
  const expanded = [];
  for (const opt of options) {
    for (const sub of expandBraces(`${prefix}${opt}${suffix}`)) {
      expanded.push(sub);
    }
  }
  return expanded;
}
function globToRegExp(pattern) {
  const normalized = pattern.replace(/\\/g, "/").replace(/^\.\//, "");
  let regexStr = "^";
  let i = 0;
  while (i < normalized.length) {
    const ch = normalized[i];
    if (ch === "*" && normalized[i + 1] === "*") {
      if (normalized[i + 2] === "/") {
        regexStr += "(?:.*/)?";
        i += 3;
      } else {
        regexStr += ".*";
        i += 2;
      }
    } else if (ch === "*") {
      regexStr += "[^/]*";
      i += 1;
    } else if (ch === "?") {
      regexStr += "[^/]";
      i += 1;
    } else if (/[.+^${}()|[\]\\]/.test(ch)) {
      regexStr += `\\${ch}`;
      i += 1;
    } else {
      regexStr += ch;
      i += 1;
    }
  }
  regexStr += "$";
  return new RegExp(regexStr);
}

// src/pricing.ts
var DEFAULT_RUNNER_RATES_USD = {
  "ubuntu-latest": 8e-3,
  "ubuntu-24.04": 8e-3,
  "ubuntu-22.04": 8e-3,
  "ubuntu-20.04": 8e-3,
  "ubuntu-24.04-arm": 5e-3,
  "ubuntu-latest-4-cores": 0.016,
  "ubuntu-latest-8-cores": 0.032,
  "ubuntu-latest-16-cores": 0.064,
  "ubuntu-latest-32-cores": 0.128,
  "ubuntu-latest-64-cores": 0.256,
  "windows-latest": 0.016,
  "windows-2025": 0.016,
  "windows-2022": 0.016,
  "windows-2019": 0.016,
  "windows-latest-8-cores": 0.064,
  "windows-latest-16-cores": 0.128,
  "macos-latest": 0.08,
  "macos-15": 0.08,
  "macos-14": 0.08,
  "macos-13": 0.08,
  "macos-latest-xlarge": 0.16,
  "macos-14-xlarge": 0.16,
  "macos-15-xlarge": 0.16,
  "self-hosted": 0
};
function resolveRunnerRate(labels, customRates = {}) {
  const normalizedLabels = labels.map((l) => l.trim().toLowerCase()).filter(Boolean);
  const mergedCustom = {};
  for (const [k, v] of Object.entries(customRates)) {
    mergedCustom[k.toLowerCase()] = v;
  }
  for (const label of normalizedLabels) {
    if (label in mergedCustom) {
      return { label, ratePerMinUsd: mergedCustom[label] };
    }
  }
  for (const label of normalizedLabels) {
    if (label in DEFAULT_RUNNER_RATES_USD) {
      return { label, ratePerMinUsd: DEFAULT_RUNNER_RATES_USD[label] };
    }
  }
  if (normalizedLabels.some((l) => l === "self-hosted" || l.includes("self-hosted"))) {
    return {
      label: normalizedLabels.find((l) => l.includes("self-hosted")) ?? "self-hosted",
      ratePerMinUsd: mergedCustom["self-hosted"] ?? 0
    };
  }
  const macLabel = normalizedLabels.find((l) => l.startsWith("macos") || l.includes("macos"));
  if (macLabel) {
    const rate = macLabel.includes("xlarge") || macLabel.includes("large") ? 0.16 : 0.08;
    return { label: macLabel, ratePerMinUsd: rate };
  }
  const winLabel = normalizedLabels.find((l) => l.startsWith("windows") || l.includes("windows"));
  if (winLabel) {
    const coreMatch = winLabel.match(/(\d+)-cores?/);
    if (coreMatch) {
      const cores = Number(coreMatch[1]);
      if (cores >= 4) {
        return { label: winLabel, ratePerMinUsd: roundUsd(cores / 2 * 0.016) };
      }
    }
    return { label: winLabel, ratePerMinUsd: 0.016 };
  }
  const linuxLabel = normalizedLabels.find(
    (l) => l.startsWith("ubuntu") || l.includes("linux")
  );
  if (linuxLabel) {
    const coreMatch = linuxLabel.match(/(\d+)-cores?/);
    if (coreMatch) {
      const cores = Number(coreMatch[1]);
      if (cores >= 4) {
        return { label: linuxLabel, ratePerMinUsd: roundUsd(cores / 2 * 8e-3) };
      }
    }
    return { label: linuxLabel, ratePerMinUsd: 8e-3 };
  }
  return {
    label: normalizedLabels[0] ?? "unknown-linux",
    ratePerMinUsd: 8e-3
  };
}
function roundUsd(value) {
  return Math.round(value * 1e4) / 1e4;
}

// src/workflowScanner.ts
var WORKFLOW_FILE_REGEX = /^\.github\/workflows\/[^/]+\.ya?ml$/i;
var INLINE_IGNORE_REGEX = /ci-bloat-guard-ignore(?!-next-line)\b/i;
var NEXT_LINE_IGNORE_REGEX = /ci-bloat-guard-ignore-next-line\b/i;
var NON_MATRIX_ARRAY_KEYS = /* @__PURE__ */ new Set([
  "branches",
  "branches-ignore",
  "paths",
  "paths-ignore",
  "tags",
  "tags-ignore",
  "types",
  "needs",
  "runs-on",
  "secrets",
  "permissions",
  "include",
  "exclude",
  "workflows"
]);
var EXPENSIVE_RUNNER_TOKEN_REGEX = /\b(macos-[\w.-]+|windows-[\w.-]+|ubuntu-[\w.-]+-\d+-cores?)\b/gi;
var CACHE_ACTION_REGEX = /\buses\s*:\s*['"]?(?:actions\/cache|Swatinem\/rust-cache|actions\/setup-[\w-]+)@/i;
var EXPLICIT_CACHE_ACTION_REGEX = /\buses\s*:\s*['"]?(?:actions\/cache|Swatinem\/rust-cache)@/i;
var CACHE_INPUT_REGEX = /^\s*cache\s*:\s*['"]?(npm|yarn|pnpm|pip|pipenv|poetry|gradle|maven|sbt|go|cargo|bundler|composer|nuget|true)\b/i;
function isWorkflowFile(filename) {
  const normalized = filename.replace(/\\/g, "/");
  return WORKFLOW_FILE_REGEX.test(normalized);
}
function stripYamlComment(line) {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
    } else if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
    } else if (ch === "#" && !inSingle && !inDouble) {
      return line.slice(0, i);
    }
  }
  return line;
}
function parsePatchHunks(patch) {
  const lines = patch.split(/\r?\n/);
  const hunks = [];
  let current = null;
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
        allOldLines: []
      };
      continue;
    }
    if (!current) {
      continue;
    }
    if (line.startsWith("+")) {
      const entry = { lineNumber: newLine, content: line.slice(1) };
      current.added.push(entry);
      current.allNewLines.push(entry);
      newLine += 1;
    } else if (line.startsWith("-")) {
      const content = line.slice(1);
      current.removed.push(content);
      current.allOldLines.push(content);
    } else if (line.startsWith("\\")) {
    } else {
      const content = line.startsWith(" ") ? line.slice(1) : line;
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
function extractRunsOnLabels(rawLine) {
  const code = stripYamlComment(rawLine).trim();
  const match = code.match(/^runs-on\s*:\s*(.+)$/i);
  if (!match) {
    return null;
  }
  const value = match[1].trim();
  if (!value || value.includes("${{")) {
    return null;
  }
  if (value.startsWith("[") && value.endsWith("]")) {
    const items = value.slice(1, -1).split(",").map((s) => s.trim().replace(/^['"]|['"]$/g, "")).filter(Boolean);
    return items.length > 0 ? items : null;
  }
  const single = value.replace(/^['"]|['"]$/g, "").trim();
  return single ? [single] : null;
}
function isLineIgnored(line, allNewLines) {
  if (INLINE_IGNORE_REGEX.test(line.content)) {
    return true;
  }
  const prev = allNewLines.find((entry) => entry.lineNumber === line.lineNumber - 1);
  if (prev && NEXT_LINE_IGNORE_REGEX.test(prev.content)) {
    return true;
  }
  return false;
}
function parseInlineArray(rawLine) {
  const code = stripYamlComment(rawLine).trim();
  const match = code.match(/^([a-zA-Z0-9_-]+)\s*:\s*\[([^\]]*)\]\s*$/);
  if (!match) {
    return null;
  }
  const key = match[1].toLowerCase();
  if (NON_MATRIX_ARRAY_KEYS.has(key)) {
    return null;
  }
  const items = match[2].split(",").map((s) => s.trim().replace(/^['"]|['"]$/g, "")).filter(Boolean);
  return { key, items };
}
function getIndent(line) {
  const match = line.match(/^(\s*)/);
  return match ? match[1].length : 0;
}
function collectMatrixDimensions(lines) {
  const dims = /* @__PURE__ */ new Map();
  let matrixIndent = null;
  let currentDimKey = null;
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
      if (existing.lineNumber === void 0 && entry.lineNumber !== void 0) {
        existing.lineNumber = entry.lineNumber;
      }
      dims.set(currentDimKey, existing);
    }
  }
  for (const [k, v] of dims.entries()) {
    if (v.count === 0) {
      dims.delete(k);
    }
  }
  return dims;
}
function scanWorkflowFile(file, options = {}) {
  if (!isWorkflowFile(file.filename) || file.status === "removed" || !file.patch) {
    return [];
  }
  const findings = [];
  const runnerRates = options.runnerRates ?? {};
  const linuxBaseline = resolveRunnerRate(["ubuntu-latest"], runnerRates).ratePerMinUsd || 8e-3;
  const hunks = parsePatchHunks(file.patch);
  const allAdded = [];
  const allRemoved = [];
  const allNewLines = [];
  let firstHunkLine = 1;
  for (const hunk of hunks) {
    if (allNewLines.length === 0) {
      firstHunkLine = hunk.firstNewLine;
    }
    allAdded.push(...hunk.added);
    allRemoved.push(...hunk.removed);
    allNewLines.push(...hunk.allNewLines);
  }
  for (const hunk of hunks) {
    let removedMaxRate = 0;
    let removedBestLabel = null;
    const removedRunnerTokens = /* @__PURE__ */ new Set();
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
    const reportedRunnerKeys = /* @__PURE__ */ new Set();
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
        if (resolved.ratePerMinUsd >= linuxBaseline * 2 && resolved.ratePerMinUsd > removedMaxRate) {
          const multiplier = Math.round(resolved.ratePerMinUsd / linuxBaseline * 10) / 10;
          const severity = resolved.ratePerMinUsd >= linuxBaseline * 4 ? "high" : "medium";
          const message = removedBestLabel && removedMaxRate > 0 ? `Switched runner from "${removedBestLabel}" ($${removedMaxRate.toFixed(3)}/min) to "${resolved.label}" ($${resolved.ratePerMinUsd.toFixed(3)}/min, ${Math.round(resolved.ratePerMinUsd / removedMaxRate * 10) / 10}x per-minute cost).` : `Added expensive runner "${resolved.label}" ($${resolved.ratePerMinUsd.toFixed(3)}/min, ${multiplier}x standard Linux rate).`;
          findings.push({
            ruleId: "workflow-expensive-runner",
            severity,
            file: file.filename,
            line: addedLine.lineNumber,
            message,
            suggestion: "Keep PR checks on standard Linux runners (ubuntu-latest) and reserve macOS / large runners for release, nightly, or platform-specific jobs.",
            snippet: addedLine.content.trim().slice(0, 120)
          });
          reportedRunnerKeys.add(`${addedLine.lineNumber}:${resolved.label}`);
        }
        continue;
      }
      const looksLikeMatrixRunner = /^(?:os|runner|runners|platform)\s*:/i.test(code) || /^-\s*['"]?(?:macos-|windows-|ubuntu-[\w.-]+-\d+-cores?)/i.test(code);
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
          const multiplier = Math.round(resolved.ratePerMinUsd / linuxBaseline * 10) / 10;
          const severity = resolved.ratePerMinUsd >= linuxBaseline * 4 ? "high" : "medium";
          findings.push({
            ruleId: "workflow-expensive-runner",
            severity,
            file: file.filename,
            line: addedLine.lineNumber,
            message: `Added expensive matrix runner "${resolved.label}" ($${resolved.ratePerMinUsd.toFixed(3)}/min, ${multiplier}x standard Linux rate).`,
            suggestion: "Limit macOS / high-core matrix entries to main-branch or scheduled runs so every PR push does not multiply compute bills.",
            snippet: addedLine.content.trim().slice(0, 120)
          });
        }
      }
    }
  }
  const hasMatrixContext = allNewLines.some((l) => /^\s*matrix\s*:/i.test(stripYamlComment(l.content))) || allRemoved.some((l) => /^\s*matrix\s*:/i.test(stripYamlComment(l)));
  if (hasMatrixContext) {
    const newDims = collectMatrixDimensions(allNewLines);
    const oldCombined = hunks.flatMap((h) => h.allOldLines.map((content) => ({ content })));
    const oldDims = collectMatrixDimensions(oldCombined);
    let matrixReported = false;
    if (newDims.size > 0) {
      let newProduct = 1;
      let oldProduct = 1;
      let hasOldMatrix = false;
      const summaryParts = [];
      let reportLine = firstHunkLine;
      for (const [key, info] of newDims.entries()) {
        newProduct *= info.count;
        summaryParts.push(`${key}: ${info.count}`);
        if (info.lineNumber !== void 0) {
          reportLine = info.lineNumber;
        }
        const prev = oldDims.get(key);
        if (prev && prev.count > 0) {
          oldProduct *= prev.count;
          hasOldMatrix = true;
        }
      }
      const matrixAnchorLine = allAdded.find(
        (l) => /^\s*(?:matrix|[a-zA-Z0-9_-]+)\s*:/i.test(stripYamlComment(l.content))
      );
      if (matrixAnchorLine) {
        reportLine = matrixAnchorLine.lineNumber;
      }
      const anchorObj = allNewLines.find((l) => l.lineNumber === reportLine);
      const ignored = anchorObj ? isLineIgnored(anchorObj, allNewLines) : false;
      if (!ignored && newProduct >= 6 && (!hasOldMatrix || newProduct > oldProduct)) {
        const growthDesc = hasOldMatrix ? `from ${oldProduct} to ${newProduct} combinations` : `to ${newProduct} combinations`;
        findings.push({
          ruleId: "workflow-matrix-expansion",
          severity: newProduct >= 8 ? "high" : "medium",
          file: file.filename,
          line: reportLine,
          message: `Workflow matrix expands ${growthDesc} (${summaryParts.join(" x ")}), multiplying CI job runs per PR.`,
          suggestion: "Keep PR matrices minimal (e.g., primary LTS version) and run full version/OS matrices on main pushes or nightly schedules."
        });
        matrixReported = true;
      }
    }
    if (!matrixReported) {
      for (const hunk of hunks) {
        const removedArrays = /* @__PURE__ */ new Map();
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
          if (prevCount > 0 && delta >= 2 && parsed.items.length >= 3 || prevCount === 0 && parsed.items.length >= 4) {
            findings.push({
              ruleId: "workflow-matrix-expansion",
              severity: parsed.items.length >= 6 || delta >= 4 ? "high" : "medium",
              file: file.filename,
              line: addedLine.lineNumber,
              message: prevCount > 0 ? `Matrix dimension "${parsed.key}" grew from ${prevCount} to ${parsed.items.length} entries (+${delta} multiplied jobs).` : `Added matrix dimension "${parsed.key}" with ${parsed.items.length} entries, multiplying CI job count.`,
              suggestion: "Trim PR matrix entries or restrict the full matrix to push-to-main / scheduled runs.",
              snippet: addedLine.content.trim().slice(0, 120)
            });
          }
        }
      }
    }
  }
  const removedConcurrencyBlock = allRemoved.some(
    (l) => /^\s*concurrency\s*:/i.test(stripYamlComment(l))
  );
  const addedConcurrencyBlock = allAdded.some(
    (l) => /^\s*concurrency\s*:/i.test(stripYamlComment(l.content))
  );
  const removedCancelInProgress = allRemoved.some(
    (l) => /^\s*cancel-in-progress\s*:\s*true\b/i.test(stripYamlComment(l))
  );
  const addedCancelInProgressTrue = allAdded.some(
    (l) => /^\s*cancel-in-progress\s*:\s*true\b/i.test(stripYamlComment(l.content))
  );
  const disabledCancelInProgress = allAdded.find(
    (l) => /^\s*cancel-in-progress\s*:\s*false\b/i.test(stripYamlComment(l.content))
  );
  if (removedConcurrencyBlock && !addedConcurrencyBlock || removedCancelInProgress && !addedCancelInProgressTrue || disabledCancelInProgress && !isLineIgnored(disabledCancelInProgress, allNewLines)) {
    const targetLine = disabledCancelInProgress?.lineNumber ?? firstHunkLine;
    const anchor = allNewLines.find((l) => l.lineNumber === targetLine);
    if (!anchor || !isLineIgnored(anchor, allNewLines)) {
      findings.push({
        ruleId: "workflow-removed-concurrency",
        severity: "medium",
        file: file.filename,
        line: targetLine,
        message: disabledCancelInProgress ? "Disabled `concurrency.cancel-in-progress` in workflow." : "Removed `concurrency` / `cancel-in-progress: true` from workflow.",
        suggestion: "Keep `concurrency` with `cancel-in-progress: true` on PR workflows so rapid pushes automatically cancel superseded CI runs."
      });
    }
  }
  const removedCacheAction = allRemoved.some(
    (l) => EXPLICIT_CACHE_ACTION_REGEX.test(stripYamlComment(l))
  );
  const removedCacheInput = allRemoved.some(
    (l) => CACHE_INPUT_REGEX.test(stripYamlComment(l))
  );
  const addedAnyCache = allAdded.some((l) => {
    const code = stripYamlComment(l.content);
    return EXPLICIT_CACHE_ACTION_REGEX.test(code) || CACHE_INPUT_REGEX.test(code) || CACHE_ACTION_REGEX.test(code) && /cache/i.test(code);
  });
  if ((removedCacheAction || removedCacheInput) && !addedAnyCache) {
    const anchor = allNewLines.find((l) => l.lineNumber === firstHunkLine);
    if (!anchor || !isLineIgnored(anchor, allNewLines)) {
      findings.push({
        ruleId: "workflow-removed-cache",
        severity: "medium",
        file: file.filename,
        line: firstHunkLine,
        message: "Removed dependency caching (`actions/cache` or `setup-*` cache input) from workflow.",
        suggestion: "Restore dependency caching so every CI run does not reinstall packages from scratch and inflate billed minutes."
      });
    }
  }
  return findings;
}

// src/bloatScanner.ts
var KNOWN_RULES = {
  "hardcoded-sleep": true,
  "unmocked-network": true,
  "oversized-fixture": true,
  "duplicate-test-block": true,
  "test-to-source-ratio": true,
  "assertionless-test": true,
  "workflow-expensive-runner": true,
  "workflow-matrix-expansion": true,
  "workflow-removed-concurrency": true,
  "workflow-removed-cache": true
};
var TEST_FILE_PATTERNS = [
  /(^|\/)(__tests__|tests?|specs?|e2e|integration)(\/|$)/i,
  /\.(test|spec)\.[cm]?[jt]sx?$/i,
  /(^|\/)test_[^/]+\.py$/i,
  /_test\.(py|go|rs|rb)$/i,
  /Test\.(java|kt|scala|cs)$/i,
  /Tests\.(cs|swift)$/i
];
var FIXTURE_EXTENSIONS = /* @__PURE__ */ new Set([
  ".snap",
  ".json",
  ".csv",
  ".xml",
  ".sql",
  ".har",
  ".txt",
  ".yaml",
  ".yml"
]);
var FIXTURE_PATH_PATTERN = /(^|\/)(__snapshots__|fixtures?|testdata|mocks?|snapshots?)(\/|$)|\.snap$/i;
var NON_SOURCE_EXTENSIONS = /* @__PURE__ */ new Set([
  ".md",
  ".mdx",
  ".txt",
  ".json",
  ".lock",
  ".yaml",
  ".yml",
  ".toml",
  ".svg",
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".ico",
  ".snap",
  ".csv"
]);
var HASH_COMMENT_EXTENSIONS = /* @__PURE__ */ new Set([".py", ".rb", ".sh", ".bash", ".zsh", ".pl", ".r"]);
var INLINE_IGNORE_REGEX2 = /ci-bloat-guard-ignore(?!-next-line)\b/i;
var NEXT_LINE_IGNORE_REGEX2 = /ci-bloat-guard-ignore-next-line\b/i;
var SLEEP_PATTERNS = [
  { regex: /\btime\.sleep\s*\(([^)]*)\)/, label: "time.sleep()", argGroup: 1 },
  { regex: /\basyncio\.sleep\s*\(([^)]*)\)/, label: "asyncio.sleep()", argGroup: 1 },
  { regex: /\bThread\.sleep\s*\(([^)]*)\)/, label: "Thread.sleep()", argGroup: 1 },
  { regex: /\btime\.Sleep\s*\(([^)]*)\)/, label: "time.Sleep()", argGroup: 1 },
  { regex: /\bpage\.waitForTimeout\s*\(([^)]*)\)/, label: "page.waitForTimeout()", argGroup: 1 },
  { regex: /\bcy\.wait\s*\(\s*(\d+)\s*\)/, label: "cy.wait(<ms>)", argGroup: 1 },
  {
    regex: /\bsetTimeout\s*\([\s\S]*,\s*(\d{3,})\s*\)/,
    label: "setTimeout(..., >=500ms)"
  }
];
var ZERO_DELAY_LITERAL_REGEX = /^\s*0+(?:\.0+)?[lLfF]?\s*$/;
var NETWORK_CALL_REGEX = /\b(?:fetch|axios\.(?:get|post|put|patch|delete|request)|requests\.(?:get|post|put|patch|delete|request)|httpx\.(?:get|post|put|patch|delete|request)|http\.(?:Get|Post|Head)|urllib\.request\.urlopen)\s*\(\s*[`'"]https?:\/\/([^`'"\s/]+)/g;
var LOCAL_OR_MOCK_HOSTS = /* @__PURE__ */ new Set([
  "localhost",
  "127.0.0.1",
  "0.0.0.0",
  "::1",
  "example.com",
  "example.org",
  "test.local"
]);
var MOCK_CONTEXT_HINT = /\b(mock|stub|nock|msw|intercept|responses\.add|httpretty|wiremock|vi\.fn|jest\.fn|fake)\b/i;
function compilePathGlobs(patterns = []) {
  return patterns.flatMap(expandBraces).map(globToRegExp);
}
function isTestFile(filename, customPatterns = []) {
  const normalized = filename.replace(/\\/g, "/");
  return TEST_FILE_PATTERNS.some((p) => p.test(normalized)) || customPatterns.some((p) => p.test(normalized));
}
function isFixtureOrSnapshotFile(filename) {
  const normalized = filename.replace(/\\/g, "/");
  const ext = (0, import_node_path.extname)(normalized).toLowerCase();
  return FIXTURE_EXTENSIONS.has(ext) && FIXTURE_PATH_PATTERN.test(normalized);
}
function isSourceCodeFile(filename) {
  const normalized = filename.replace(/\\/g, "/");
  if (isTestFile(normalized) || isFixtureOrSnapshotFile(normalized)) {
    return false;
  }
  if (normalized.startsWith(".github/") || normalized.startsWith("docs/")) {
    return false;
  }
  const ext = (0, import_node_path.extname)(normalized).toLowerCase();
  return ext.length > 0 && !NON_SOURCE_EXTENSIONS.has(ext);
}
function extractAddedLinesFromPatch(patch) {
  const lines = patch.split(/\r?\n/);
  const added = [];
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
    if (line.startsWith("+")) {
      added.push({
        lineNumber: currentNewLine,
        content: line.slice(1)
      });
      currentNewLine += 1;
    } else if (line.startsWith("-")) {
    } else if (line.startsWith("\\")) {
    } else if (currentNewLine > 0) {
      currentNewLine += 1;
    }
  }
  return added;
}
function regexEnd(line, start, prev) {
  if (prev > 0 && line[prev] === "!" && /[\w$)\]]/.test(line[prev - 1])) return -1;
  if (prev >= 0 && !"=([{,:;!?&|>".includes(line[prev])) {
    let first = prev;
    while (first >= 0 && /[\w$]/.test(line[first])) first -= 1;
    if (!["return", "throw", "case", "yield"].includes(line.slice(first + 1, prev + 1))) {
      return -1;
    }
  }
  let inClass = false;
  for (let i = start + 1; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === "\\") i += 1;
    else if (ch === "[") inClass = true;
    else if (ch === "]") inClass = false;
    else if (ch === "/" && !inClass) return i + 1;
  }
  return -1;
}
function maskStringsAndComments(addedLines, filename) {
  const ext = (0, import_node_path.extname)(filename).toLowerCase();
  const usesRegexLiterals = /^\.[cm]?[jt]sx?$/.test(ext);
  const usesHashComment = HASH_COMMENT_EXTENSIONS.has(ext);
  const usesJsx = ext === ".jsx" || ext === ".tsx";
  let inBlockComment = false;
  let inBacktick = false;
  let templateBraceStack = [];
  let tripleQuote = null;
  let prevLineNumber = -1;
  const maskedLines = [];
  for (const entry of addedLines) {
    if (prevLineNumber !== -1 && entry.lineNumber !== prevLineNumber + 1) {
      inBlockComment = false;
      inBacktick = false;
      templateBraceStack = [];
      tripleQuote = null;
    }
    prevLineNumber = entry.lineNumber;
    const line = entry.content;
    const out = new Array(line.length).fill(" ");
    let lastToken = -1;
    let inSingleQuote = false;
    let inDoubleQuote = false;
    let i = 0;
    while (i < line.length) {
      const ch = line[i];
      const next = line[i + 1] ?? "";
      const next3 = line.slice(i, i + 3);
      if (inBlockComment) {
        if (ch === "*" && next === "/") {
          inBlockComment = false;
          i += 2;
        } else {
          i += 1;
        }
        continue;
      }
      if (tripleQuote) {
        if (ch === "\\") {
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
        if (ch === "\\") {
          i += 2;
        } else if (ch === "$" && next === "{") {
          templateBraceStack.push(0);
          inBacktick = false;
          i += 2;
        } else if (ch === "`") {
          inBacktick = false;
          i += 1;
        } else {
          i += 1;
        }
        continue;
      }
      if (inSingleQuote) {
        if (ch === "\\") {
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
        if (ch === "\\") {
          i += 2;
        } else if (ch === '"') {
          inDoubleQuote = false;
          i += 1;
        } else {
          i += 1;
        }
        continue;
      }
      if (usesJsx && ch === "<") {
        const textNode = line.slice(i).match(/^<([A-Za-z][\w:.-]*)(?:\s+[\w:.-]+(?:\s*=\s*(?:"[^"{}<>]*"|'[^'{}<>]*'))?)*\s*>([^<>{}]+)<\/\1\s*>/);
        if (textNode) {
          i += textNode[0].length;
          lastToken = i - 1;
          continue;
        }
      }
      if (usesHashComment && ch === "#") {
        break;
      }
      if (!usesHashComment && ch === "/" && next === "/") {
        break;
      }
      if (!usesHashComment && ch === "/" && next === "*") {
        inBlockComment = true;
        i += 2;
        continue;
      }
      if (usesRegexLiterals && ch === "/") {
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
        if (ch === "{") {
          templateBraceStack[templateBraceStack.length - 1] += 1;
        } else if (ch === "}") {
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
      if (!usesHashComment && ch === "`") {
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
    maskedLines.push(out.join(""));
  }
  return maskedLines;
}
function isCommentLine(content) {
  const trimmed = content.trim();
  return trimmed.startsWith("//") || trimmed.startsWith("#") || trimmed.startsWith("/*") || trimmed.startsWith("*") || trimmed.startsWith('"""') || trimmed.startsWith("'''");
}
function normalizeTestBody(lines) {
  return lines.map((line) => line.trim()).filter((line) => line.length > 0 && !isCommentLine(line)).join("\n").replace(/(["'`])(?:\\.|(?!\1).)*\1/g, "<STR>").replace(/\b\d+(?:\.\d+)?\b/g, "<NUM>").replace(/\s+/g, " ").trim();
}
var ASSERTION_PATTERN = /\b(?:expect|assert\w*|should|rejects|resolves|toThrow|toBe\w*|toEqual|toStrictEqual|toContain\w*|toMatch\w*|toHave\w*|fail|verify)\s*[(.!]|(?:\b(?:t|require|assert|Assertions|Assert|pytest|unittest)\.(?:Error|Errorf|Fatal|Fatalf|Fail|FailNow|raises|warns|approx|[A-Z]\w+))|\bassert\b|\bassert_(?:eq|ne)!/;
var SMOKE_TEST_NAME_HINT = /\b(smoke|does not throw|doesn't throw|renders without crashing)\b/i;
function extractAddedTestBlocks(addedLines, codeOnlyLines) {
  const blocks = [];
  const testHeaderRegex = /^\s*(?:(?:it|test)(?:\.(?:only|skip|concurrent))?\s*\(\s*['"`]([^'"`]+)['"`]|def\s+(test_[a-zA-Z0-9_]+)\s*\(|func\s+(Test[a-zA-Z0-9_]+)\s*\()/;
  let current = null;
  let lastLineNumber = -1;
  for (let idx = 0; idx < addedLines.length; idx += 1) {
    const entry = addedLines[idx];
    const codeOnly = codeOnlyLines[idx] ?? "";
    const prevEntry = idx > 0 ? addedLines[idx - 1] : null;
    const isContiguous = lastLineNumber === -1 || entry.lineNumber === lastLineNumber + 1;
    const match = entry.content.match(testHeaderRegex);
    if (match) {
      if (current && current.bodyLines.length >= 4) {
        blocks.push(current);
      }
      const headerIgnored = INLINE_IGNORE_REGEX2.test(entry.content) || Boolean(
        prevEntry && prevEntry.lineNumber === entry.lineNumber - 1 && NEXT_LINE_IGNORE_REGEX2.test(prevEntry.content)
      );
      current = {
        name: match[1] || match[2] || match[3] || "unnamed-test",
        startLine: entry.lineNumber,
        bodyLines: [],
        codeLines: [],
        ignored: headerIgnored,
        isJsStyle: Boolean(match[1])
      };
    } else if (current) {
      if (!isContiguous) {
        if (current.bodyLines.length >= 4) {
          blocks.push(current);
        }
        current = null;
      } else {
        if (INLINE_IGNORE_REGEX2.test(entry.content)) {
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
function scanPullRequestDiff(files, options) {
  const customTestPatterns = compilePathGlobs(options.testFilePatterns);
  const enableTestScan = options.enableTestScan !== false;
  const enableWorkflowScan = options.enableWorkflowScan !== false;
  const findings = [];
  const ignored = (options.ignorePaths ?? []).flatMap(expandBraces).map(globToRegExp);
  const disabled = new Set(options.disabledRules ?? []);
  for (const rule of disabled) {
    if (!Object.hasOwn(KNOWN_RULES, rule)) {
      (options.warn ?? console.warn)(`Unknown disabled rule ID: ${rule}`);
    }
  }
  const enabled = (rule) => !disabled.has(rule);
  let filesScanned = 0;
  let testFilesChanged = 0;
  let addedTestLines = 0;
  let addedSourceLines = 0;
  const duplicateBodyMap = /* @__PURE__ */ new Map();
  for (const file of files) {
    const normalizedPath = file.filename.replace(/\\/g, "/").replace(/^\.\//, "");
    if (ignored.some((pattern) => pattern.test(normalizedPath))) continue;
    filesScanned += 1;
    if (enableWorkflowScan && isWorkflowFile(file.filename)) {
      findings.push(
        ...scanWorkflowFile(file, {
          runnerRates: options.runnerRates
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
    if (enabled("oversized-fixture") && isFixture && file.status !== "removed") {
      let sizeBytes = file.sizeBytes ?? 0;
      if (sizeBytes === 0 && options.cwd) {
        const diskPath = (0, import_node_path.resolve)(options.cwd, file.filename);
        if ((0, import_node_fs.existsSync)(diskPath) && (0, import_node_fs.statSync)(diskPath).isFile()) {
          sizeBytes = (0, import_node_fs.statSync)(diskPath).size;
        }
      }
      if (sizeBytes === 0 && file.patch) {
        const addedBytes = extractAddedLinesFromPatch(file.patch).reduce(
          (acc, l) => acc + Buffer.byteLength(l.content, "utf8") + 1,
          0
        );
        sizeBytes = addedBytes;
      }
      const sizeKb = Math.round(sizeBytes / 1024 * 10) / 10;
      if (sizeKb > options.maxFixtureKb) {
        findings.push({
          ruleId: "oversized-fixture",
          severity: sizeKb > options.maxFixtureKb * 3 ? "high" : "medium",
          file: file.filename,
          message: `Fixture/snapshot file is ${sizeKb} KB (limit: ${options.maxFixtureKb} KB).`,
          suggestion: "Trim unnecessary fields, generate synthetic fixtures programmatically, or replace broad snapshots with targeted assertions."
        });
      }
    }
    if (!isTest || !file.patch) {
      continue;
    }
    const addedLines = extractAddedLinesFromPatch(file.patch);
    const codeOnlyLines = maskStringsAndComments(addedLines, file.filename);
    for (let idx = 0; idx < addedLines.length; idx += 1) {
      const entry = addedLines[idx];
      const codeOnly = codeOnlyLines[idx] ?? "";
      const prevEntry = idx > 0 ? addedLines[idx - 1] : null;
      if (INLINE_IGNORE_REGEX2.test(entry.content)) {
        continue;
      }
      if (prevEntry && prevEntry.lineNumber === entry.lineNumber - 1 && NEXT_LINE_IGNORE_REGEX2.test(prevEntry.content)) {
        continue;
      }
      if (codeOnly.trim().length === 0) {
        continue;
      }
      for (const pattern of enabled("hardcoded-sleep") ? SLEEP_PATTERNS : []) {
        const match = codeOnly.match(pattern.regex);
        if (!match) {
          continue;
        }
        if (pattern.argGroup !== void 0 && ZERO_DELAY_LITERAL_REGEX.test(match[pattern.argGroup] ?? "")) {
          continue;
        }
        if (pattern.label.startsWith("setTimeout")) {
          const delayMs = Number.parseInt(match[1] ?? "0", 10);
          if (delayMs < 500) {
            continue;
          }
        }
        findings.push({
          ruleId: "hardcoded-sleep",
          severity: "high",
          file: file.filename,
          line: entry.lineNumber,
          message: `Hardcoded delay detected in test (${pattern.label}).`,
          suggestion: "Use fake timers, explicit condition polling (waitFor), or event-driven synchronization instead of fixed sleeps.",
          snippet: entry.content.trim().slice(0, 120)
        });
        break;
      }
      if (enabled("unmocked-network") && !MOCK_CONTEXT_HINT.test(codeOnly)) {
        for (const netMatch of entry.content.matchAll(NETWORK_CALL_REGEX)) {
          const matchIndex = netMatch.index ?? -1;
          if (matchIndex < 0 || codeOnly[matchIndex] === " ") {
            continue;
          }
          const host = (netMatch[1] ?? "").split(":")[0].toLowerCase();
          if (host && !LOCAL_OR_MOCK_HOSTS.has(host) && !host.endsWith(".local")) {
            findings.push({
              ruleId: "unmocked-network",
              severity: "high",
              file: file.filename,
              line: entry.lineNumber,
              message: `Potentially unmocked external HTTP call to "${host}" inside a test.`,
              suggestion: "Mock external HTTP dependencies (e.g., MSW, nock, responses, httptest) so CI runs stay fast and deterministic.",
              snippet: entry.content.trim().slice(0, 120)
            });
            break;
          }
        }
      }
    }
    const blocks = extractAddedTestBlocks(addedLines, codeOnlyLines);
    for (const block of blocks) {
      const signature = normalizeTestBody(block.bodyLines);
      if (enabled("duplicate-test-block") && signature.length >= 40) {
        const list = duplicateBodyMap.get(signature) ?? [];
        list.push({ file: file.filename, name: block.name, line: block.startLine });
        duplicateBodyMap.set(signature, list);
      }
      if (enabled("assertionless-test") && !block.ignored && !SMOKE_TEST_NAME_HINT.test(block.name)) {
        const nonEmptyCodeLines = block.codeLines.map((l) => l.trim()).filter((l) => l.length > 0 && !/^[}\]);,]+$/.test(l));
        const looksClosed = !block.isJsStyle || block.bodyLines.some((l) => /^\s*\}\s*\)\s*;?\s*$/.test(l));
        const joinedCode = block.codeLines.join("\n");
        if (looksClosed && nonEmptyCodeLines.length >= 3 && !ASSERTION_PATTERN.test(joinedCode)) {
          findings.push({
            ruleId: "assertionless-test",
            severity: "medium",
            file: file.filename,
            line: block.startLine,
            message: `Added test "${block.name}" (${nonEmptyCodeLines.length} statements) has no obvious assertions.`,
            suggestion: "Add explicit assertions (e.g., expect/assert) or remove no-op AI-generated tests that inflate CI time without catching regressions."
          });
        }
      }
    }
  }
  for (const occurrences of duplicateBodyMap.values()) {
    if (occurrences.length >= 2) {
      const first = occurrences[0];
      const others = occurrences.slice(1, 4).map((o) => `"${o.name}" (L${o.line})`).join(", ");
      findings.push({
        ruleId: "duplicate-test-block",
        severity: occurrences.length >= 3 ? "high" : "medium",
        file: first.file,
        line: first.line,
        message: `${occurrences.length} near-identical test blocks added ("${first.name}" matches ${others}).`,
        suggestion: "Consolidate repetitive cases into table-driven / parameterized tests (e.g., test.each, @pytest.mark.parametrize)."
      });
    }
  }
  let testToSourceRatio = null;
  if (addedSourceLines > 0 && addedTestLines > 0) {
    testToSourceRatio = Math.round(addedTestLines / addedSourceLines * 10) / 10;
    if (enabled("test-to-source-ratio") && addedTestLines >= options.minTestLinesForRatio && testToSourceRatio > options.maxTestToSrcRatio) {
      findings.push({
        ruleId: "test-to-source-ratio",
        severity: "low",
        file: "(PR-wide)",
        message: `Added ${addedTestLines} test lines vs ${addedSourceLines} source lines (${testToSourceRatio}x, threshold: ${options.maxTestToSrcRatio}x).`,
        suggestion: "Review AI-generated tests for redundant assertions or boilerplate cases that add CI runtime without new branch coverage."
      });
    }
  }
  return {
    filesScanned,
    testFilesChanged,
    addedTestLines,
    addedSourceLines,
    testToSourceRatio,
    findings
  };
}
function parseRawUnifiedDiff(rawDiff) {
  const sections = rawDiff.split(/^diff --git /m).filter((s) => s.trim().length > 0);
  const files = [];
  for (const section of sections) {
    const lines = section.split(/\r?\n/);
    const header = lines[0] ?? "";
    const pathMatch = header.match(/^a\/(.+?)\s+b\/(.+)$/);
    if (!pathMatch) {
      continue;
    }
    const filename = pathMatch[2];
    const isDeleted = lines.some((l) => l.startsWith("deleted file mode"));
    const isNew = lines.some((l) => l.startsWith("new file mode"));
    const hunkStartIdx = lines.findIndex((l) => l.startsWith("@@ "));
    const patch = hunkStartIdx >= 0 ? lines.slice(hunkStartIdx).join("\n") : "";
    let additions = 0;
    let deletions = 0;
    if (patch) {
      let inHunk = false;
      for (const l of patch.split("\n")) {
        if (l.startsWith("@@ ")) {
          inHunk = true;
          continue;
        }
        if (!inHunk) {
          continue;
        }
        if (l.startsWith("+")) {
          additions += 1;
        } else if (l.startsWith("-")) {
          deletions += 1;
        }
      }
    }
    files.push({
      filename,
      status: isDeleted ? "removed" : isNew ? "added" : "modified",
      additions,
      deletions,
      patch
    });
  }
  return files;
}

// src/testReportParser.ts
var import_node_fs2 = require("node:fs");
var import_node_path2 = require("node:path");

// node_modules/fast-xml-parser/src/util.js
var nameStartChar = ":A-Za-z_\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u037D\\u037F-\\u1FFF\\u200C-\\u200D\\u2070-\\u218F\\u2C00-\\u2FEF\\u3001-\\uD7FF\\uF900-\\uFDCF\\uFDF0-\\uFFFD";
var nameChar = nameStartChar + "\\-.\\d\\u00B7\\u0300-\\u036F\\u203F-\\u2040";
var nameRegexp = "[" + nameStartChar + "][" + nameChar + "]*";
var regexName = new RegExp("^" + nameRegexp + "$");
function getAllMatches(string, regex) {
  const matches = [];
  let match = regex.exec(string);
  while (match) {
    const allmatches = [];
    allmatches.startIndex = regex.lastIndex - match[0].length;
    const len = match.length;
    for (let index = 0; index < len; index++) {
      allmatches.push(match[index]);
    }
    matches.push(allmatches);
    match = regex.exec(string);
  }
  return matches;
}
var isName = function(string) {
  const match = regexName.exec(string);
  return !(match === null || typeof match === "undefined");
};
function isExist(v) {
  return typeof v !== "undefined";
}
var DANGEROUS_PROPERTY_NAMES = [
  // '__proto__',
  // 'constructor',
  // 'prototype',
  "hasOwnProperty",
  "toString",
  "valueOf",
  "__defineGetter__",
  "__defineSetter__",
  "__lookupGetter__",
  "__lookupSetter__"
];
var criticalProperties = ["__proto__", "constructor", "prototype"];

// node_modules/fast-xml-parser/src/validator.js
var defaultOptions = {
  allowBooleanAttributes: false,
  //A tag can have attributes without any value
  unpairedTags: []
};
function validate(xmlData, options) {
  options = Object.assign({}, defaultOptions, options);
  const tags = [];
  let tagFound = false;
  let reachedRoot = false;
  if (xmlData[0] === "\uFEFF") {
    xmlData = xmlData.substr(1);
  }
  for (let i = 0; i < xmlData.length; i++) {
    if (xmlData[i] === "<" && xmlData[i + 1] === "?") {
      i += 2;
      i = readPI(xmlData, i);
      if (i.err) return i;
    } else if (xmlData[i] === "<") {
      let tagStartPos = i;
      i++;
      if (xmlData[i] === "!") {
        i = readCommentAndCDATA(xmlData, i);
        continue;
      } else {
        let closingTag = false;
        if (xmlData[i] === "/") {
          closingTag = true;
          i++;
        }
        let tagName = "";
        for (; i < xmlData.length && xmlData[i] !== ">" && xmlData[i] !== " " && xmlData[i] !== "	" && xmlData[i] !== "\n" && xmlData[i] !== "\r"; i++) {
          tagName += xmlData[i];
        }
        tagName = tagName.trim();
        if (tagName[tagName.length - 1] === "/") {
          tagName = tagName.substring(0, tagName.length - 1);
          i--;
        }
        if (!validateTagName(tagName)) {
          let msg;
          if (tagName.trim().length === 0) {
            msg = "Invalid space after '<'.";
          } else {
            msg = "Tag '" + tagName + "' is an invalid name.";
          }
          return getErrorObject("InvalidTag", msg, getLineNumberForPosition(xmlData, i));
        }
        const result = readAttributeStr(xmlData, i);
        if (result === false) {
          return getErrorObject("InvalidAttr", "Attributes for '" + tagName + "' have open quote.", getLineNumberForPosition(xmlData, i));
        }
        let attrStr = result.value;
        i = result.index;
        if (attrStr[attrStr.length - 1] === "/") {
          const attrStrStart = i - attrStr.length;
          attrStr = attrStr.substring(0, attrStr.length - 1);
          const isValid = validateAttributeString(attrStr, options);
          if (isValid === true) {
            tagFound = true;
          } else {
            return getErrorObject(isValid.err.code, isValid.err.msg, getLineNumberForPosition(xmlData, attrStrStart + isValid.err.line));
          }
        } else if (closingTag) {
          if (!result.tagClosed) {
            return getErrorObject("InvalidTag", "Closing tag '" + tagName + "' doesn't have proper closing.", getLineNumberForPosition(xmlData, i));
          } else if (attrStr.trim().length > 0) {
            return getErrorObject("InvalidTag", "Closing tag '" + tagName + "' can't have attributes or invalid starting.", getLineNumberForPosition(xmlData, tagStartPos));
          } else if (tags.length === 0) {
            return getErrorObject("InvalidTag", "Closing tag '" + tagName + "' has not been opened.", getLineNumberForPosition(xmlData, tagStartPos));
          } else {
            const otg = tags.pop();
            if (tagName !== otg.tagName) {
              let openPos = getLineNumberForPosition(xmlData, otg.tagStartPos);
              return getErrorObject(
                "InvalidTag",
                "Expected closing tag '" + otg.tagName + "' (opened in line " + openPos.line + ", col " + openPos.col + ") instead of closing tag '" + tagName + "'.",
                getLineNumberForPosition(xmlData, tagStartPos)
              );
            }
            if (tags.length == 0) {
              reachedRoot = true;
            }
          }
        } else {
          const isValid = validateAttributeString(attrStr, options);
          if (isValid !== true) {
            return getErrorObject(isValid.err.code, isValid.err.msg, getLineNumberForPosition(xmlData, i - attrStr.length + isValid.err.line));
          }
          if (reachedRoot === true) {
            return getErrorObject("InvalidXml", "Multiple possible root nodes found.", getLineNumberForPosition(xmlData, i));
          } else if (options.unpairedTags.indexOf(tagName) !== -1) {
          } else {
            tags.push({ tagName, tagStartPos });
          }
          tagFound = true;
        }
        for (i++; i < xmlData.length; i++) {
          if (xmlData[i] === "<") {
            if (xmlData[i + 1] === "!") {
              i++;
              i = readCommentAndCDATA(xmlData, i);
              continue;
            } else if (xmlData[i + 1] === "?") {
              i = readPI(xmlData, ++i);
              if (i.err) return i;
            } else {
              break;
            }
          } else if (xmlData[i] === "&") {
            const afterAmp = validateAmpersand(xmlData, i);
            if (afterAmp == -1)
              return getErrorObject("InvalidChar", "char '&' is not expected.", getLineNumberForPosition(xmlData, i));
            i = afterAmp;
          } else {
            if (reachedRoot === true && !isWhiteSpace(xmlData[i])) {
              return getErrorObject("InvalidXml", "Extra text at the end", getLineNumberForPosition(xmlData, i));
            }
          }
        }
        if (xmlData[i] === "<") {
          i--;
        }
      }
    } else {
      if (isWhiteSpace(xmlData[i])) {
        continue;
      }
      return getErrorObject("InvalidChar", "char '" + xmlData[i] + "' is not expected.", getLineNumberForPosition(xmlData, i));
    }
  }
  if (!tagFound) {
    return getErrorObject("InvalidXml", "Start tag expected.", 1);
  } else if (tags.length == 1) {
    return getErrorObject("InvalidTag", "Unclosed tag '" + tags[0].tagName + "'.", getLineNumberForPosition(xmlData, tags[0].tagStartPos));
  } else if (tags.length > 0) {
    return getErrorObject("InvalidXml", "Invalid '" + JSON.stringify(tags.map((t) => t.tagName), null, 4).replace(/\r?\n/g, "") + "' found.", { line: 1, col: 1 });
  }
  return true;
}
function isWhiteSpace(char) {
  return char === " " || char === "	" || char === "\n" || char === "\r";
}
function readPI(xmlData, i) {
  const start = i;
  for (; i < xmlData.length; i++) {
    if (xmlData[i] == "?" || xmlData[i] == " ") {
      const tagname = xmlData.substr(start, i - start);
      if (i > 5 && tagname === "xml") {
        return getErrorObject("InvalidXml", "XML declaration allowed only at the start of the document.", getLineNumberForPosition(xmlData, i));
      } else if (xmlData[i] == "?" && xmlData[i + 1] == ">") {
        i++;
        break;
      } else {
        continue;
      }
    }
  }
  return i;
}
function readCommentAndCDATA(xmlData, i) {
  if (xmlData.length > i + 5 && xmlData[i + 1] === "-" && xmlData[i + 2] === "-") {
    for (i += 3; i < xmlData.length; i++) {
      if (xmlData[i] === "-" && xmlData[i + 1] === "-" && xmlData[i + 2] === ">") {
        i += 2;
        break;
      }
    }
  } else if (xmlData.length > i + 8 && xmlData[i + 1] === "D" && xmlData[i + 2] === "O" && xmlData[i + 3] === "C" && xmlData[i + 4] === "T" && xmlData[i + 5] === "Y" && xmlData[i + 6] === "P" && xmlData[i + 7] === "E") {
    let angleBracketsCount = 1;
    for (i += 8; i < xmlData.length; i++) {
      if (xmlData[i] === "<") {
        angleBracketsCount++;
      } else if (xmlData[i] === ">") {
        angleBracketsCount--;
        if (angleBracketsCount === 0) {
          break;
        }
      }
    }
  } else if (xmlData.length > i + 9 && xmlData[i + 1] === "[" && xmlData[i + 2] === "C" && xmlData[i + 3] === "D" && xmlData[i + 4] === "A" && xmlData[i + 5] === "T" && xmlData[i + 6] === "A" && xmlData[i + 7] === "[") {
    for (i += 8; i < xmlData.length; i++) {
      if (xmlData[i] === "]" && xmlData[i + 1] === "]" && xmlData[i + 2] === ">") {
        i += 2;
        break;
      }
    }
  }
  return i;
}
var doubleQuote = '"';
var singleQuote = "'";
function readAttributeStr(xmlData, i) {
  let attrStr = "";
  let startChar = "";
  let tagClosed = false;
  for (; i < xmlData.length; i++) {
    if (xmlData[i] === doubleQuote || xmlData[i] === singleQuote) {
      if (startChar === "") {
        startChar = xmlData[i];
      } else if (startChar !== xmlData[i]) {
      } else {
        startChar = "";
      }
    } else if (xmlData[i] === ">") {
      if (startChar === "") {
        tagClosed = true;
        break;
      }
    }
    attrStr += xmlData[i];
  }
  if (startChar !== "") {
    return false;
  }
  return {
    value: attrStr,
    index: i,
    tagClosed
  };
}
function scanAttributeTokens(attrStr) {
  const tokens = [];
  const len = attrStr.length;
  let i = 0;
  while (i < len) {
    const tokenStart = i;
    while (i < len && isWhiteSpace(attrStr[i])) i++;
    if (i >= len) break;
    if (attrStr[i] === "=") {
      i++;
      continue;
    }
    const leadingWs = attrStr.slice(tokenStart, i);
    const nameStart = i;
    while (i < len && !isWhiteSpace(attrStr[i]) && attrStr[i] !== "=") i++;
    const name = attrStr.slice(nameStart, i);
    let equalsGroup;
    let j = i;
    while (j < len && isWhiteSpace(attrStr[j])) j++;
    if (j < len && attrStr[j] === "=") {
      equalsGroup = attrStr.slice(i, j + 1);
      i = j + 1;
    }
    let quoteChar;
    let value;
    let k = i;
    while (k < len && isWhiteSpace(attrStr[k])) k++;
    if (k < len && (attrStr[k] === '"' || attrStr[k] === "'")) {
      const valueStart = k + 1;
      const closeIdx = attrStr.indexOf(attrStr[k], valueStart);
      if (closeIdx !== -1) {
        quoteChar = attrStr[k];
        value = attrStr.slice(valueStart, closeIdx);
        i = closeIdx + 1;
      }
    }
    const token = { startIndex: tokenStart };
    token[1] = leadingWs;
    token[2] = name;
    token[3] = equalsGroup;
    token[4] = quoteChar !== void 0 ? true : void 0;
    token[5] = quoteChar;
    token[6] = value;
    tokens.push(token);
  }
  return tokens;
}
function validateAttributeString(attrStr, options) {
  const matches = scanAttributeTokens(attrStr);
  const attrNames = {};
  for (let i = 0; i < matches.length; i++) {
    if (matches[i][1].length === 0) {
      return getErrorObject("InvalidAttr", "Attribute '" + matches[i][2] + "' has no space in starting.", getPositionFromMatch(matches[i]));
    } else if (matches[i][3] !== void 0 && matches[i][4] === void 0) {
      return getErrorObject("InvalidAttr", "Attribute '" + matches[i][2] + "' is without value.", getPositionFromMatch(matches[i]));
    } else if (matches[i][3] === void 0 && !options.allowBooleanAttributes) {
      return getErrorObject("InvalidAttr", "boolean attribute '" + matches[i][2] + "' is not allowed.", getPositionFromMatch(matches[i]));
    }
    const attrName = matches[i][2];
    if (!validateAttrName(attrName)) {
      return getErrorObject("InvalidAttr", "Attribute '" + attrName + "' is an invalid name.", getPositionFromMatch(matches[i]));
    }
    if (!Object.prototype.hasOwnProperty.call(attrNames, attrName)) {
      attrNames[attrName] = 1;
    } else {
      return getErrorObject("InvalidAttr", "Attribute '" + attrName + "' is repeated.", getPositionFromMatch(matches[i]));
    }
  }
  return true;
}
function validateNumberAmpersand(xmlData, i) {
  let re = /\d/;
  if (xmlData[i] === "x") {
    i++;
    re = /[\da-fA-F]/;
  }
  for (; i < xmlData.length; i++) {
    if (xmlData[i] === ";")
      return i;
    if (!xmlData[i].match(re))
      break;
  }
  return -1;
}
function validateAmpersand(xmlData, i) {
  i++;
  if (xmlData[i] === ";")
    return -1;
  if (xmlData[i] === "#") {
    i++;
    return validateNumberAmpersand(xmlData, i);
  }
  let count = 0;
  for (; i < xmlData.length; i++, count++) {
    if (xmlData[i].match(/\w/) && count < 20)
      continue;
    if (xmlData[i] === ";")
      break;
    return -1;
  }
  return i;
}
function getErrorObject(code, message, lineNumber) {
  return {
    err: {
      code,
      msg: message,
      line: lineNumber.line || lineNumber,
      col: lineNumber.col
    }
  };
}
function validateAttrName(attrName) {
  return isName(attrName);
}
function validateTagName(tagname) {
  return isName(tagname);
}
function getLineNumberForPosition(xmlData, index) {
  const lines = xmlData.substring(0, index).split(/\r?\n/);
  return {
    line: lines.length,
    // column number is last line's length + 1, because column numbering starts at 1:
    col: lines[lines.length - 1].length + 1
  };
}
function getPositionFromMatch(match) {
  return match.startIndex + match[1].length;
}

// node_modules/@nodable/entities/src/entities.js
var CURRENCY = {
  cent: "\xA2",
  pound: "\xA3",
  curren: "\xA4",
  yen: "\xA5",
  euro: "\u20AC",
  dollar: "$",
  fnof: "\u0192",
  inr: "\u20B9",
  af: "\u060B",
  birr: "\u1265\u122D",
  peso: "\u20B1",
  rub: "\u20BD",
  won: "\u20A9",
  yuan: "\xA5",
  cedil: "\xB8"
};
var XML = {
  amp: "&",
  apos: "'",
  gt: ">",
  lt: "<",
  quot: '"'
};
var COMMON_HTML = {
  nbsp: "\xA0",
  copy: "\xA9",
  reg: "\xAE",
  trade: "\u2122",
  mdash: "\u2014",
  ndash: "\u2013",
  hellip: "\u2026",
  laquo: "\xAB",
  raquo: "\xBB",
  lsquo: "\u2018",
  rsquo: "\u2019",
  ldquo: "\u201C",
  rdquo: "\u201D",
  bull: "\u2022",
  para: "\xB6",
  sect: "\xA7",
  deg: "\xB0",
  frac12: "\xBD",
  frac14: "\xBC",
  frac34: "\xBE"
};

// node_modules/@nodable/entities/src/EntityDecoder.js
var ENTITY_ACTION = Object.freeze({
  /** Resolve and expand the entity normally. */
  ALLOW: "allow",
  /** Silently skip this entity — it will not be registered. */
  BLOCK: "block",
  /** Throw an error, aborting entity registration entirely. */
  THROW: "throw"
});
var SPECIAL_CHARS = new Set("!?\\\\/[]$%{}^&*()<>|+");
function validateEntityName(name) {
  if (name[0] === "#") {
    throw new Error(`[EntityReplacer] Invalid character '#' in entity name: "${name}"`);
  }
  for (const ch of name) {
    if (SPECIAL_CHARS.has(ch)) {
      throw new Error(`[EntityReplacer] Invalid character '${ch}' in entity name: "${name}"`);
    }
  }
  return name;
}
function mergeEntityMaps(...maps) {
  const out = /* @__PURE__ */ Object.create(null);
  for (const map of maps) {
    if (!map) continue;
    for (const key of Object.keys(map)) {
      const raw = map[key];
      if (typeof raw === "string") {
        out[key] = raw;
      } else if (raw && typeof raw === "object" && raw.val !== void 0) {
        const val = raw.val;
        if (typeof val === "string") {
          out[key] = val;
        }
      }
    }
  }
  return out;
}
var LIMIT_TIER_EXTERNAL = "external";
var LIMIT_TIER_BASE = "base";
var LIMIT_TIER_ALL = "all";
function parseLimitTiers(raw) {
  if (!raw || raw === LIMIT_TIER_EXTERNAL) return /* @__PURE__ */ new Set([LIMIT_TIER_EXTERNAL]);
  if (raw === LIMIT_TIER_ALL) return /* @__PURE__ */ new Set([LIMIT_TIER_ALL]);
  if (raw === LIMIT_TIER_BASE) return /* @__PURE__ */ new Set([LIMIT_TIER_BASE]);
  if (Array.isArray(raw)) return new Set(raw);
  return /* @__PURE__ */ new Set([LIMIT_TIER_EXTERNAL]);
}
var NCR_LEVEL = Object.freeze({ allow: 0, leave: 1, remove: 2, throw: 3 });
var XML10_ALLOWED_C0 = /* @__PURE__ */ new Set([9, 10, 13]);
function parseNCRConfig(ncr) {
  if (!ncr) {
    return { xmlVersion: 1, onLevel: NCR_LEVEL.allow, nullLevel: NCR_LEVEL.remove };
  }
  const xmlVersion = ncr.xmlVersion === 1.1 ? 1.1 : 1;
  const onLevel = NCR_LEVEL[ncr.onNCR] ?? NCR_LEVEL.allow;
  const nullLevel = NCR_LEVEL[ncr.nullNCR] ?? NCR_LEVEL.remove;
  const clampedNull = Math.max(nullLevel, NCR_LEVEL.remove);
  return { xmlVersion, onLevel, nullLevel: clampedNull };
}
var EntityDecoder = class {
  /**
   * @param {object} [options]
   * @param {object|null}  [options.namedEntities]        — extra named entities merged into base map
   * @param {object}  [options.limit]                 — security limits
   * @param {number}       [options.limit.maxTotalExpansions=0]  — 0 = unlimited
   * @param {number}       [options.limit.maxExpandedLength=0]   — 0 = unlimited
   * @param {'external'|'base'|'all'|string[]} [options.limit.applyLimitsTo='external']
   *   Which entity tiers count against the security limits:
   *   - 'external' (default) — only input/runtime + persistent external entities
   *   - 'base'               — only DEFAULT_XML_ENTITIES + namedEntities
   *   - 'all'                — every entity regardless of tier
   *   - string[]             — explicit combination, e.g. ['external', 'base']
   * @param {((resolved: string, original: string) => string)|null} [options.postCheck=null]
   * @param {string[]} [options.remove=[]] — entity names (e.g. ['nbsp', '#13']) to delete (replace with empty string)
   * @param {string[]} [options.leave=[]]  — entity names to keep as literal (unchanged in output)
   * @param {object}   [options.ncr]       — Numeric Character Reference controls
   * @param {1.0|1.1}  [options.ncr.xmlVersion=1.0]
   *   XML version governing which codepoint ranges are restricted:
   *   - 1.0 — C0 controls U+0001–U+001F (except U+0009/000A/000D) are prohibited
   *   - 1.1 — C0 controls are allowed when written as NCRs; C1 (U+007F–U+009F) decoded as-is
   * @param {'allow'|'leave'|'remove'|'throw'} [options.ncr.onNCR='allow']
   *   Base action for numeric references. Severity order: allow < leave < remove < throw.
   *   For codepoint ranges that carry a minimum level (surrogates → remove, XML 1.0 C0 → remove),
   *   the effective action is max(onNCR, rangeMinimum).
   * @param {'remove'|'throw'} [options.ncr.nullNCR='remove']
   *   Action for U+0000 (null). 'allow' and 'leave' are clamped to 'remove' since null is never safe.
   * @param {((name: string, value: string) => 'allow'|'block'|'throw')|null} [options.onExternalEntity=null]
   *   Hook called when an external entity is registered via `setExternalEntities()` or
   *   `addExternalEntity()`. Return `ENTITY_ACTION.ALLOW` to accept the entity,
   *   `ENTITY_ACTION.BLOCK` to silently skip it, or `ENTITY_ACTION.THROW` to abort with an error.
   * @param {((name: string, value: string) => 'allow'|'block'|'throw')|null} [options.onInputEntity=null]
   *   Hook called when an input entity is registered via `addInputEntities()`. Return
   *   `ENTITY_ACTION.ALLOW` to accept, `ENTITY_ACTION.BLOCK` to silently skip, or
   *   `ENTITY_ACTION.THROW` to abort with an error.
   */
  constructor(options = {}) {
    this._limit = options.limit || {};
    this._maxTotalExpansions = this._limit.maxTotalExpansions || 0;
    this._maxExpandedLength = this._limit.maxExpandedLength || 0;
    this._postCheck = typeof options.postCheck === "function" ? options.postCheck : (r) => r;
    this._limitTiers = parseLimitTiers(this._limit.applyLimitsTo ?? LIMIT_TIER_EXTERNAL);
    this._numericAllowed = options.numericAllowed ?? true;
    this._baseMap = mergeEntityMaps(XML, options.namedEntities || null);
    this._externalMap = /* @__PURE__ */ Object.create(null);
    this._inputMap = /* @__PURE__ */ Object.create(null);
    this._totalExpansions = 0;
    this._expandedLength = 0;
    this._removeSet = new Set(options.remove && Array.isArray(options.remove) ? options.remove : []);
    this._leaveSet = new Set(options.leave && Array.isArray(options.leave) ? options.leave : []);
    const ncrCfg = parseNCRConfig(options.ncr);
    this._ncrXmlVersion = ncrCfg.xmlVersion;
    this._ncrOnLevel = ncrCfg.onLevel;
    this._ncrNullLevel = ncrCfg.nullLevel;
    this._onExternalEntity = typeof options.onExternalEntity === "function" ? options.onExternalEntity : null;
    this._onInputEntity = typeof options.onInputEntity === "function" ? options.onInputEntity : null;
  }
  // -------------------------------------------------------------------------
  // Private: registration hook dispatch
  // -------------------------------------------------------------------------
  /**
   * Invoke a registration hook for a single entity name/value pair.
   * Returns true when the entity should be accepted, false when it should be
   * silently skipped (BLOCK), and throws when the hook returns THROW.
   *
   * @param {((name: string, value: string) => 'allow'|'block'|'throw')|null} hook
   * @param {string} name
   * @param {string} value
   * @param {string} context  — used in error messages ('external' | 'input')
   * @returns {boolean}  true = accept, false = skip
   */
  _applyRegistrationHook(hook, name, value, context) {
    if (!hook) return true;
    const action = hook(name, value);
    if (action === ENTITY_ACTION.BLOCK) return false;
    if (action === ENTITY_ACTION.THROW) {
      throw new Error(
        `[EntityDecoder] Registration of ${context} entity "&${name};" was rejected by hook`
      );
    }
    return true;
  }
  // -------------------------------------------------------------------------
  // Persistent external entity registration
  // -------------------------------------------------------------------------
  /**
   * Replace the full set of persistent external entities.
   * All keys are validated — throws on invalid characters.
   * If `onExternalEntity` is set, it is called once per entry; entries that
   * return `ENTITY_ACTION.BLOCK` are silently omitted, `ENTITY_ACTION.THROW`
   * aborts the whole call.
   * @param {Record<string, string | { regex?: RegExp, val: string }>} map
   */
  setExternalEntities(map) {
    if (map) {
      for (const key of Object.keys(map)) {
        validateEntityName(key);
      }
    }
    if (!this._onExternalEntity) {
      this._externalMap = mergeEntityMaps(map);
      return;
    }
    const flat = mergeEntityMaps(map);
    const filtered = /* @__PURE__ */ Object.create(null);
    for (const [name, value] of Object.entries(flat)) {
      if (this._applyRegistrationHook(this._onExternalEntity, name, value, "external")) {
        filtered[name] = value;
      }
    }
    this._externalMap = filtered;
  }
  /**
   * Add a single persistent external entity.
   * If `onExternalEntity` is set it is called before the entity is stored;
   * `ENTITY_ACTION.BLOCK` silently skips storage, `ENTITY_ACTION.THROW` raises.
   * @param {string} key
   * @param {string} value
   */
  addExternalEntity(key, value) {
    validateEntityName(key);
    if (typeof value === "string" && value.indexOf("&") === -1) {
      if (this._applyRegistrationHook(this._onExternalEntity, key, value, "external")) {
        this._externalMap[key] = value;
      }
    }
  }
  // -------------------------------------------------------------------------
  // Input / runtime entity registration (per document)
  // -------------------------------------------------------------------------
  /**
   * Inject DOCTYPE entities for the current document.
   * Also resets per-document expansion counters.
   * If `onInputEntity` is set it is called once per entry; entries returning
   * `ENTITY_ACTION.BLOCK` are silently omitted, `ENTITY_ACTION.THROW` aborts.
   * @param {Record<string, string | { regx?: RegExp, regex?: RegExp, val: string }>} map
   */
  addInputEntities(map) {
    this._totalExpansions = 0;
    this._expandedLength = 0;
    if (!this._onInputEntity) {
      this._inputMap = mergeEntityMaps(map);
      return;
    }
    const flat = mergeEntityMaps(map);
    const filtered = /* @__PURE__ */ Object.create(null);
    for (const [name, value] of Object.entries(flat)) {
      if (this._applyRegistrationHook(this._onInputEntity, name, value, "input")) {
        filtered[name] = value;
      }
    }
    this._inputMap = filtered;
  }
  // -------------------------------------------------------------------------
  // Per-document reset
  // -------------------------------------------------------------------------
  /**
   * Wipe input/runtime entities and reset counters.
   * Call this before processing each new document.
   * @returns {this}
   */
  reset() {
    this._inputMap = /* @__PURE__ */ Object.create(null);
    this._totalExpansions = 0;
    this._expandedLength = 0;
    return this;
  }
  // -------------------------------------------------------------------------
  // XML version (can be set after construction, e.g. once parser reads <?xml?>)
  // -------------------------------------------------------------------------
  /**
   * Update the XML version used for NCR classification.
   * Call this as soon as the document's `<?xml version="...">` declaration is parsed.
   * @param {1.0|1.1|number} version
   */
  setXmlVersion(version) {
    this._ncrXmlVersion = version === 1.1 ? 1.1 : 1;
  }
  // -------------------------------------------------------------------------
  // Primary API
  // -------------------------------------------------------------------------
  /**
   * Replace all entity references in `str` in a single pass.
   *
   * @param {string} str
   * @returns {string}
   */
  decode(str) {
    if (typeof str !== "string" || str.length === 0) return str;
    if (str.indexOf("&") === -1) return str;
    const original = str;
    const chunks = [];
    const len = str.length;
    let last = 0;
    let i = 0;
    const limitExpansions = this._maxTotalExpansions > 0;
    const limitLength = this._maxExpandedLength > 0;
    const checkLimits = limitExpansions || limitLength;
    while (i < len) {
      if (str.charCodeAt(i) !== 38) {
        i++;
        continue;
      }
      let j = i + 1;
      while (j < len && str.charCodeAt(j) !== 59 && j - i <= 32) j++;
      if (j >= len || str.charCodeAt(j) !== 59) {
        i++;
        continue;
      }
      const token = str.slice(i + 1, j);
      if (token.length === 0) {
        i++;
        continue;
      }
      let replacement;
      let tier;
      if (this._removeSet.has(token)) {
        replacement = "";
        if (tier === void 0) {
          tier = LIMIT_TIER_EXTERNAL;
        }
      } else if (this._leaveSet.has(token)) {
        i++;
        continue;
      } else if (token.charCodeAt(0) === 35) {
        const ncrResult = this._resolveNCR(token);
        if (ncrResult === void 0) {
          i++;
          continue;
        }
        replacement = ncrResult;
        tier = LIMIT_TIER_BASE;
      } else {
        const resolved = this._resolveName(token);
        replacement = resolved?.value;
        tier = resolved?.tier;
      }
      if (replacement === void 0) {
        i++;
        continue;
      }
      if (i > last) chunks.push(str.slice(last, i));
      chunks.push(replacement);
      last = j + 1;
      i = last;
      if (checkLimits && this._tierCounts(tier)) {
        if (limitExpansions) {
          this._totalExpansions++;
          if (this._totalExpansions > this._maxTotalExpansions) {
            throw new Error(
              `[EntityReplacer] Entity expansion count limit exceeded: ${this._totalExpansions} > ${this._maxTotalExpansions}`
            );
          }
        }
        if (limitLength) {
          const delta = replacement.length - (token.length + 2);
          if (delta > 0) {
            this._expandedLength += delta;
            if (this._expandedLength > this._maxExpandedLength) {
              throw new Error(
                `[EntityReplacer] Expanded content length limit exceeded: ${this._expandedLength} > ${this._maxExpandedLength}`
              );
            }
          }
        }
      }
    }
    if (last < len) chunks.push(str.slice(last));
    const result = chunks.length === 0 ? str : chunks.join("");
    return this._postCheck(result, original);
  }
  // -------------------------------------------------------------------------
  // Private: limit tier check
  // -------------------------------------------------------------------------
  /**
   * Returns true if a resolved entity of the given tier should count
   * against the expansion/length limits.
   * @param {string} tier  — LIMIT_TIER_EXTERNAL | LIMIT_TIER_BASE
   * @returns {boolean}
   */
  _tierCounts(tier) {
    if (this._limitTiers.has(LIMIT_TIER_ALL)) return true;
    return this._limitTiers.has(tier);
  }
  // -------------------------------------------------------------------------
  // Private: entity resolution
  // -------------------------------------------------------------------------
  /**
   * Resolve a named entity token (without & and ;).
   * Priority: inputMap > externalMap > baseMap
   * Returns the resolved value tagged with its limit tier.
   *
   * @param {string} name
   * @returns {{ value: string, tier: string }|undefined}
   */
  _resolveName(name) {
    if (name in this._inputMap) return { value: this._inputMap[name], tier: LIMIT_TIER_EXTERNAL };
    if (name in this._externalMap) return { value: this._externalMap[name], tier: LIMIT_TIER_EXTERNAL };
    if (name in this._baseMap) return { value: this._baseMap[name], tier: LIMIT_TIER_BASE };
    return void 0;
  }
  /**
   * Classify a codepoint and return the minimum action level that must be applied.
   * Returns -1 when no minimum is imposed (normal allow path).
   *
   * Ranges checked (in priority order):
   *   1. U+0000            — null, governed by nullNCR (always ≥ remove)
   *   2. U+D800–U+DFFF     — surrogates, always prohibited (min: remove)
   *   3. U+0001–U+001F \ {0x09,0x0A,0x0D}  — XML 1.0 restricted C0 (min: remove)
   *      (skipped in XML 1.1 — C0 controls are allowed when written as NCRs)
   *
   * @param {number} cp  — codepoint
   * @returns {number}   — minimum NCR_LEVEL value, or -1 for no restriction
   */
  _classifyNCR(cp) {
    if (cp === 0) return this._ncrNullLevel;
    if (cp >= 55296 && cp <= 57343) return NCR_LEVEL.remove;
    if (this._ncrXmlVersion === 1) {
      if (cp >= 1 && cp <= 31 && !XML10_ALLOWED_C0.has(cp)) return NCR_LEVEL.remove;
    }
    return -1;
  }
  /**
   * Execute a resolved NCR action.
   *
   * @param {number} action   — NCR_LEVEL value
   * @param {string} token    — raw token (e.g. '#38') for error messages
   * @param {number} cp       — codepoint, used only for error messages
   * @returns {string|undefined}
   *   - decoded character string  → 'allow'
   *   - ''                        → 'remove'
   *   - undefined                 → 'leave' (caller must skip past '&' only)
   *   - throws Error              → 'throw'
   */
  _applyNCRAction(action, token, cp) {
    switch (action) {
      case NCR_LEVEL.allow:
        return String.fromCodePoint(cp);
      case NCR_LEVEL.remove:
        return "";
      case NCR_LEVEL.leave:
        return void 0;
      // signal: keep literal
      case NCR_LEVEL.throw:
        throw new Error(
          `[EntityDecoder] Prohibited numeric character reference &${token}; (U+${cp.toString(16).toUpperCase().padStart(4, "0")})`
        );
      default:
        return String.fromCodePoint(cp);
    }
  }
  /**
   * Full NCR resolution pipeline for a numeric token.
   *
   * Steps:
   *   1. Parse the codepoint (decimal or hex).
   *   2. Validate the raw codepoint range (NaN, <0, >0x10FFFF).
   *   3. If numericAllowed is false and no minimum restriction applies → leave as-is.
   *   4. Classify the codepoint to find the minimum required action level.
   *   5. Resolve effective action = max(onNCR, minimum).
   *   6. Apply and return.
   *
   * @param {string} token  — e.g. '#38', '#x26', '#X26'
   * @returns {string|undefined}
   *   - string (incl. '')  — replacement ('' = remove)
   *   - undefined          — leave original &token; as-is
   */
  _resolveNCR(token) {
    const second = token.charCodeAt(1);
    let cp;
    if (second === 120 || second === 88) {
      cp = parseInt(token.slice(2), 16);
    } else {
      cp = parseInt(token.slice(1), 10);
    }
    if (Number.isNaN(cp) || cp < 0 || cp > 1114111) return void 0;
    const minimum = this._classifyNCR(cp);
    if (!this._numericAllowed && minimum < NCR_LEVEL.remove) return void 0;
    const effective = minimum === -1 ? this._ncrOnLevel : Math.max(this._ncrOnLevel, minimum);
    return this._applyNCRAction(effective, token, cp);
  }
};

// node_modules/fast-xml-parser/src/xmlparser/OptionsBuilder.js
var defaultOnDangerousProperty = (name) => {
  if (DANGEROUS_PROPERTY_NAMES.includes(name)) {
    return "__" + name;
  }
  return name;
};
var defaultOptions2 = {
  preserveOrder: false,
  attributeNamePrefix: "@_",
  attributesGroupName: false,
  textNodeName: "#text",
  ignoreAttributes: true,
  removeNSPrefix: false,
  // remove NS from tag name or attribute name if true
  allowBooleanAttributes: false,
  //a tag can have attributes without any value
  //ignoreRootElement : false,
  parseTagValue: true,
  parseAttributeValue: false,
  trimValues: true,
  //Trim string values of tag and attributes
  cdataPropName: false,
  numberParseOptions: {
    hex: true,
    leadingZeros: true,
    eNotation: true,
    unicode: false
  },
  tagValueProcessor: function(tagName, val) {
    return val;
  },
  attributeValueProcessor: function(attrName, val) {
    return val;
  },
  stopNodes: [],
  //nested tags will not be parsed even for errors
  alwaysCreateTextNode: false,
  isArray: () => false,
  commentPropName: false,
  unpairedTags: [],
  processEntities: true,
  htmlEntities: false,
  entityDecoder: null,
  ignoreDeclaration: false,
  ignorePiTags: false,
  transformTagName: false,
  transformAttributeName: false,
  updateTag: function(tagName, jPath, attrs) {
    return tagName;
  },
  // skipEmptyListItem: false
  captureMetaData: false,
  maxNestedTags: 100,
  strictReservedNames: true,
  jPath: true,
  // if true, pass jPath string to callbacks; if false, pass matcher instance
  onDangerousProperty: defaultOnDangerousProperty
};
function validatePropertyName(propertyName, optionName) {
  if (typeof propertyName !== "string") {
    return;
  }
  const normalized = propertyName.toLowerCase();
  if (DANGEROUS_PROPERTY_NAMES.some((dangerous) => normalized === dangerous.toLowerCase())) {
    throw new Error(
      `[SECURITY] Invalid ${optionName}: "${propertyName}" is a reserved JavaScript keyword that could cause prototype pollution`
    );
  }
  if (criticalProperties.some((dangerous) => normalized === dangerous.toLowerCase())) {
    throw new Error(
      `[SECURITY] Invalid ${optionName}: "${propertyName}" is a reserved JavaScript keyword that could cause prototype pollution`
    );
  }
}
function normalizeProcessEntities(value, htmlEntities) {
  if (typeof value === "boolean") {
    return {
      enabled: value,
      // true or false
      maxEntitySize: 1e4,
      maxExpansionDepth: 1e4,
      maxTotalExpansions: Infinity,
      maxExpandedLength: 1e5,
      maxEntityCount: 1e3,
      allowedTags: null,
      tagFilter: null,
      appliesTo: "all"
    };
  }
  if (typeof value === "object" && value !== null) {
    return {
      enabled: value.enabled !== false,
      maxEntitySize: Math.max(1, value.maxEntitySize ?? 1e4),
      maxExpansionDepth: Math.max(1, value.maxExpansionDepth ?? 1e4),
      maxTotalExpansions: Math.max(1, value.maxTotalExpansions ?? Infinity),
      maxExpandedLength: Math.max(1, value.maxExpandedLength ?? 1e5),
      maxEntityCount: Math.max(1, value.maxEntityCount ?? 1e3),
      allowedTags: value.allowedTags ?? null,
      tagFilter: value.tagFilter ?? null,
      appliesTo: value.appliesTo ?? "all"
    };
  }
  return normalizeProcessEntities(true);
}
var buildOptions = function(options) {
  const built = Object.assign({}, defaultOptions2, options);
  const propertyNameOptions = [
    { value: built.attributeNamePrefix, name: "attributeNamePrefix" },
    { value: built.attributesGroupName, name: "attributesGroupName" },
    { value: built.textNodeName, name: "textNodeName" },
    { value: built.cdataPropName, name: "cdataPropName" },
    { value: built.commentPropName, name: "commentPropName" }
  ];
  for (const { value, name } of propertyNameOptions) {
    if (value) {
      validatePropertyName(value, name);
    }
  }
  if (built.onDangerousProperty === null) {
    built.onDangerousProperty = defaultOnDangerousProperty;
  }
  built.processEntities = normalizeProcessEntities(built.processEntities, built.htmlEntities);
  built.unpairedTagsSet = new Set(built.unpairedTags);
  if (built.stopNodes && Array.isArray(built.stopNodes)) {
    built.stopNodes = built.stopNodes.map((node) => {
      if (typeof node === "string" && node.startsWith("*.")) {
        return ".." + node.substring(2);
      }
      return node;
    });
  }
  return built;
};

// node_modules/fast-xml-parser/src/xmlparser/xmlNode.js
var METADATA_SYMBOL;
if (typeof Symbol !== "function") {
  METADATA_SYMBOL = "@@xmlMetadata";
} else {
  METADATA_SYMBOL = /* @__PURE__ */ Symbol("XML Node Metadata");
}
var XmlNode = class {
  constructor(tagname) {
    this.tagname = tagname;
    this.child = [];
    this[":@"] = /* @__PURE__ */ Object.create(null);
  }
  add(key, val) {
    if (key === "__proto__") key = "#__proto__";
    this.child.push({ [key]: val });
  }
  addChild(node, startIndex) {
    if (node.tagname === "__proto__") node.tagname = "#__proto__";
    if (node[":@"] && Object.keys(node[":@"]).length > 0) {
      this.child.push({ [node.tagname]: node.child, [":@"]: node[":@"] });
    } else {
      this.child.push({ [node.tagname]: node.child });
    }
    this.addStartIndex(startIndex);
  }
  addStartIndex(startIndex) {
    if (startIndex !== void 0) {
      this.child[this.child.length - 1][METADATA_SYMBOL] = { startIndex };
    }
  }
  addEndIndex(endIndex) {
    const lastChild = this.child[this.child.length - 1];
    if (lastChild !== void 0 && lastChild[METADATA_SYMBOL] !== void 0 && lastChild[METADATA_SYMBOL].endIndex === void 0) {
      lastChild[METADATA_SYMBOL].endIndex = endIndex;
    }
  }
  /** symbol used for metadata */
  static getMetaDataSymbol() {
    return METADATA_SYMBOL;
  }
};

// node_modules/xml-naming/src/index.js
var nameStartChar10 = ":A-Za-z_\xC0-\xD6\xD8-\xF6\xF8-\u02FF\u0370-\u037D\u037F-\u0486\u0488-\u1FFF\u200C-\u200D\u2070-\u218F\u2C00-\u2FEF\u3001-\uD7FF\uF900-\uFDCF\uFDF0-\uFFFD";
var nameChar10 = nameStartChar10 + "\\-\\.\\d\xB7\u0300-\u036F\u203F-\u2040";
var nameStartChar11 = ":A-Za-z_\xC0-\u02FF\u0370-\u037D\u037F-\u0486\u0488-\u1FFF\u200C-\u200D\u2070-\u218F\u2C00-\u2FEF\u3001-\uD7FF\uF900-\uFDCF\uFDF0-\uFFFD\u{10000}-\u{EFFFF}";
var nameChar11 = nameStartChar11 + "\\-\\.\\d\xB7\u0300-\u036F\u0487\u203F-\u2040";
var XML_WS = "\\x20\\x09\\x0D\\x0A";
var buildRegexes = (startChar, char, flags = "") => {
  const ncStart = startChar.replace(":", "");
  const ncChar = char.replace(":", "");
  const ncNamePat = `[${ncStart}][${ncChar}]*`;
  return {
    name: new RegExp(`^[${startChar}][${char}]*$`, flags),
    ncName: new RegExp(`^${ncNamePat}$`, flags),
    qName: new RegExp(`^${ncNamePat}(?::${ncNamePat})?$`, flags),
    nmToken: new RegExp(`^[${char}]+$`, flags),
    nmTokens: new RegExp(`^[${char}]+(?:[${XML_WS}]+[${char}]+)*$`, flags)
  };
};
var regexes10 = buildRegexes(nameStartChar10, nameChar10);
var regexes11 = buildRegexes(nameStartChar11, nameChar11, "u");
var nameStartCharAscii = ":A-Za-z_";
var nameCharAscii = nameStartCharAscii + "\\-\\.\\d";
var regexesAscii = buildRegexes(nameStartCharAscii, nameCharAscii);
var getRegexes = (xmlVersion = "1.0", asciiOnly = false) => {
  if (asciiOnly) return regexesAscii;
  return xmlVersion === "1.1" ? regexes11 : regexes10;
};
var qName = (str, { xmlVersion = "1.0", asciiOnly = false } = {}) => typeof str === "string" && getRegexes(xmlVersion, asciiOnly).qName.test(str);

// node_modules/fast-xml-parser/src/xmlparser/DocTypeReader.js
var DocTypeReader = class {
  constructor(options, xmlVersion) {
    this.suppressValidationErr = !options;
    this.options = options;
    this.xmlVersion = xmlVersion || 1;
  }
  setXmlVersion(xmlVersion = 1) {
    this.xmlVersion = xmlVersion;
  }
  readDocType(xmlData, i) {
    const entities = /* @__PURE__ */ Object.create(null);
    let entityCount = 0;
    if (xmlData[i + 3] === "O" && xmlData[i + 4] === "C" && xmlData[i + 5] === "T" && xmlData[i + 6] === "Y" && xmlData[i + 7] === "P" && xmlData[i + 8] === "E") {
      i = i + 9;
      let angleBracketsCount = 1;
      let hasBody = false, comment = false;
      let quoteChar = null;
      let exp = "";
      for (; i < xmlData.length; i++) {
        if (quoteChar !== null) {
          if (xmlData[i] === quoteChar) quoteChar = null;
          exp += xmlData[i];
          continue;
        }
        if (!hasBody && !comment && (xmlData[i] === '"' || xmlData[i] === "'")) {
          quoteChar = xmlData[i];
          exp += xmlData[i];
          continue;
        }
        if (xmlData[i] === "<" && !comment) {
          if (hasBody && hasSeq(xmlData, "!ENTITY", i)) {
            i += 7;
            let entityName, val;
            [entityName, val, i] = this.readEntityExp(xmlData, i + 1, this.suppressValidationErr);
            if (val.indexOf("&") === -1) {
              if (this.options.enabled !== false && this.options.maxEntityCount != null && entityCount >= this.options.maxEntityCount) {
                throw new Error(
                  `Entity count (${entityCount + 1}) exceeds maximum allowed (${this.options.maxEntityCount})`
                );
              }
              entities[entityName] = val;
              entityCount++;
            }
          } else if (hasBody && hasSeq(xmlData, "!ELEMENT", i)) {
            i += 8;
            const { index } = this.readElementExp(xmlData, i + 1);
            i = index;
          } else if (hasBody && hasSeq(xmlData, "!ATTLIST", i)) {
            i += 8;
          } else if (hasBody && hasSeq(xmlData, "!NOTATION", i)) {
            i += 9;
            const { index } = this.readNotationExp(xmlData, i + 1, this.suppressValidationErr);
            i = index;
          } else if (hasSeq(xmlData, "!--", i)) comment = true;
          else throw new Error(`Invalid DOCTYPE`);
          angleBracketsCount++;
          exp = "";
        } else if (xmlData[i] === ">") {
          if (comment) {
            if (xmlData[i - 1] === "-" && xmlData[i - 2] === "-") {
              comment = false;
              angleBracketsCount--;
            }
          } else {
            angleBracketsCount--;
          }
          if (angleBracketsCount === 0) {
            break;
          }
        } else if (xmlData[i] === "[") {
          hasBody = true;
        } else {
          exp += xmlData[i];
        }
      }
      if (quoteChar !== null || angleBracketsCount !== 0) {
        throw new Error(`Unclosed DOCTYPE`);
      }
    } else {
      throw new Error(`Invalid Tag instead of DOCTYPE`);
    }
    return { entities, i };
  }
  readEntityExp(xmlData, i) {
    i = skipWhitespace(xmlData, i);
    const startIndex = i;
    while (i < xmlData.length && !/\s/.test(xmlData[i]) && xmlData[i] !== '"' && xmlData[i] !== "'") {
      i++;
    }
    let entityName = xmlData.substring(startIndex, i);
    validateEntityName2(entityName, { xmlVersion: this.xmlVersion });
    i = skipWhitespace(xmlData, i);
    if (!this.suppressValidationErr) {
      if (xmlData.substring(i, i + 6).toUpperCase() === "SYSTEM") {
        throw new Error("External entities are not supported");
      } else if (xmlData[i] === "%") {
        throw new Error("Parameter entities are not supported");
      }
    }
    let entityValue = "";
    [i, entityValue] = this.readIdentifierVal(xmlData, i, "entity");
    if (this.options.enabled !== false && this.options.maxEntitySize != null && entityValue.length > this.options.maxEntitySize) {
      throw new Error(
        `Entity "${entityName}" size (${entityValue.length}) exceeds maximum allowed size (${this.options.maxEntitySize})`
      );
    }
    i--;
    return [entityName, entityValue, i];
  }
  readNotationExp(xmlData, i) {
    i = skipWhitespace(xmlData, i);
    const startIndex = i;
    while (i < xmlData.length && !/\s/.test(xmlData[i])) {
      i++;
    }
    let notationName = xmlData.substring(startIndex, i);
    !this.suppressValidationErr && validateEntityName2(notationName, { xmlVersion: this.xmlVersion });
    i = skipWhitespace(xmlData, i);
    const identifierType = xmlData.substring(i, i + 6).toUpperCase();
    if (!this.suppressValidationErr && identifierType !== "SYSTEM" && identifierType !== "PUBLIC") {
      throw new Error(`Expected SYSTEM or PUBLIC, found "${identifierType}"`);
    }
    i += identifierType.length;
    i = skipWhitespace(xmlData, i);
    let publicIdentifier = null;
    let systemIdentifier = null;
    if (identifierType === "PUBLIC") {
      [i, publicIdentifier] = this.readIdentifierVal(xmlData, i, "publicIdentifier");
      i = skipWhitespace(xmlData, i);
      if (xmlData[i] === '"' || xmlData[i] === "'") {
        [i, systemIdentifier] = this.readIdentifierVal(xmlData, i, "systemIdentifier");
      }
    } else if (identifierType === "SYSTEM") {
      [i, systemIdentifier] = this.readIdentifierVal(xmlData, i, "systemIdentifier");
      if (!this.suppressValidationErr && !systemIdentifier) {
        throw new Error("Missing mandatory system identifier for SYSTEM notation");
      }
    }
    return { notationName, publicIdentifier, systemIdentifier, index: --i };
  }
  readIdentifierVal(xmlData, i, type) {
    let identifierVal = "";
    const startChar = xmlData[i];
    if (startChar !== '"' && startChar !== "'") {
      throw new Error(`Expected quoted string, found "${startChar}"`);
    }
    i++;
    const startIndex = i;
    while (i < xmlData.length && xmlData[i] !== startChar) {
      i++;
    }
    identifierVal = xmlData.substring(startIndex, i);
    if (xmlData[i] !== startChar) {
      throw new Error(`Unterminated ${type} value`);
    }
    i++;
    return [i, identifierVal];
  }
  readElementExp(xmlData, i) {
    i = skipWhitespace(xmlData, i);
    const startIndex = i;
    while (i < xmlData.length && !/\s/.test(xmlData[i])) {
      i++;
    }
    let elementName = xmlData.substring(startIndex, i);
    if (!this.suppressValidationErr && !qName(elementName, { xmlVersion: this.xmlVersion })) {
      throw new Error(`Invalid element name: "${elementName}"`);
    }
    i = skipWhitespace(xmlData, i);
    let contentModel = "";
    if (xmlData[i] === "E" && hasSeq(xmlData, "MPTY", i)) i += 4;
    else if (xmlData[i] === "A" && hasSeq(xmlData, "NY", i)) i += 2;
    else if (xmlData[i] === "(") {
      i++;
      const startIndex2 = i;
      while (i < xmlData.length && xmlData[i] !== ")") {
        i++;
      }
      contentModel = xmlData.substring(startIndex2, i);
      if (xmlData[i] !== ")") {
        throw new Error("Unterminated content model");
      }
    } else if (!this.suppressValidationErr) {
      throw new Error(`Invalid Element Expression, found "${xmlData[i]}"`);
    }
    return {
      elementName,
      contentModel: contentModel.trim(),
      index: i
    };
  }
  readAttlistExp(xmlData, i) {
    i = skipWhitespace(xmlData, i);
    let startIndex = i;
    while (i < xmlData.length && !/\s/.test(xmlData[i])) {
      i++;
    }
    let elementName = xmlData.substring(startIndex, i);
    validateEntityName2(elementName, { xmlVersion: this.xmlVersion });
    i = skipWhitespace(xmlData, i);
    startIndex = i;
    while (i < xmlData.length && !/\s/.test(xmlData[i])) {
      i++;
    }
    let attributeName = xmlData.substring(startIndex, i);
    if (!validateEntityName2(attributeName, { xmlVersion: this.xmlVersion })) {
      throw new Error(`Invalid attribute name: "${attributeName}"`);
    }
    i = skipWhitespace(xmlData, i);
    let attributeType = "";
    if (xmlData.substring(i, i + 8).toUpperCase() === "NOTATION") {
      attributeType = "NOTATION";
      i += 8;
      i = skipWhitespace(xmlData, i);
      if (xmlData[i] !== "(") {
        throw new Error(`Expected '(', found "${xmlData[i]}"`);
      }
      i++;
      let allowedNotations = [];
      while (i < xmlData.length && xmlData[i] !== ")") {
        const startIndex2 = i;
        while (i < xmlData.length && xmlData[i] !== "|" && xmlData[i] !== ")") {
          i++;
        }
        let notation = xmlData.substring(startIndex2, i);
        notation = notation.trim();
        if (!validateEntityName2(notation, { xmlVersion: this.xmlVersion })) {
          throw new Error(`Invalid notation name: "${notation}"`);
        }
        allowedNotations.push(notation);
        if (xmlData[i] === "|") {
          i++;
          i = skipWhitespace(xmlData, i);
        }
      }
      if (xmlData[i] !== ")") {
        throw new Error("Unterminated list of notations");
      }
      i++;
      attributeType += " (" + allowedNotations.join("|") + ")";
    } else {
      const startIndex2 = i;
      while (i < xmlData.length && !/\s/.test(xmlData[i])) {
        i++;
      }
      attributeType += xmlData.substring(startIndex2, i);
      const validTypes = ["CDATA", "ID", "IDREF", "IDREFS", "ENTITY", "ENTITIES", "NMTOKEN", "NMTOKENS"];
      if (!this.suppressValidationErr && !validTypes.includes(attributeType.toUpperCase())) {
        throw new Error(`Invalid attribute type: "${attributeType}"`);
      }
    }
    i = skipWhitespace(xmlData, i);
    let defaultValue = "";
    if (xmlData.substring(i, i + 8).toUpperCase() === "#REQUIRED") {
      defaultValue = "#REQUIRED";
      i += 8;
    } else if (xmlData.substring(i, i + 7).toUpperCase() === "#IMPLIED") {
      defaultValue = "#IMPLIED";
      i += 7;
    } else {
      [i, defaultValue] = this.readIdentifierVal(xmlData, i, "ATTLIST");
    }
    return {
      elementName,
      attributeName,
      attributeType,
      defaultValue,
      index: i
    };
  }
};
var skipWhitespace = (data, index) => {
  while (index < data.length && /\s/.test(data[index])) {
    index++;
  }
  return index;
};
function hasSeq(data, seq, i) {
  for (let j = 0; j < seq.length; j++) {
    if (seq[j] !== data[i + j + 1]) return false;
  }
  return true;
}
function validateEntityName2(name, xmlVersion) {
  if (qName(name, { xmlVersion }))
    return name;
  else
    throw new Error(`Invalid entity name ${name}`);
}

// node_modules/anynum/digitTable.js
var SCRIPT_ZEROS = [
  // Basic Latin (ASCII) — included for completeness / pass-through
  48,
  // 0-9
  // Arabic scripts
  1632,
  // Arabic-Indic ٠١٢٣٤٥٦٧٨٩
  1776,
  // Extended Arabic-Indic (Urdu/Persian/Sindhi) ۰۱۲۳
  // Indic scripts
  2406,
  // Devanagari ०१२३४५६७८९
  2534,
  // Bengali ০১২৩৪৫৬৭৮৯
  2662,
  // Gurmukhi ੦੧੨੩੪੫੬੭੮੯
  2790,
  // Gujarati ૦૧૨૩૪૫૬૭૮૯
  2918,
  // Odia ୦୧୨୩୪୫୬୭୮୯
  3046,
  // Tamil ௦௧௨௩௪௫௬௭௮௯
  3174,
  // Telugu ౦౧౨౩౪౫౬౭౮౯
  3302,
  // Kannada ೦೧೨೩೪೫೬೭೮೯
  3430,
  // Malayalam ൦൧൨൩൪൫൬൭൮൯
  3558,
  // Sinhala Archaic ෦෧෨෩෪෫෬෭෮෯
  // Southeast Asian scripts
  3664,
  // Thai ๐๑๒๓๔๕๖๗๘๙
  3792,
  // Lao ໐໑໒໓໔໕໖໗໘໙
  3872,
  // Tibetan ༠༡༢༣༤༥༦༧༨༩
  4160,
  // Myanmar ၀၁၂၃၄၅၆၇၈၉
  4240,
  // Myanmar Shan ႐႑႒႓႔႕႖႗႘႙
  6112,
  // Khmer ០១២៣៤៥៦៧៨៩
  6160,
  // Mongolian ᠐᠑᠒᠓᠔᠕᠖᠗᠘᠙
  6470,
  // Limbu ᥆᥇᥈᥉᥊᥋᥌᥍᥎᥏
  6608,
  // New Tai Lue ᧐᧑᧒᧓᧔᧕᧖᧗᧘᧙
  6784,
  // Tai Tham Hora ᪀᪁᪂᪃᪄᪅᪆᪇᪈᪉
  6800,
  // Tai Tham Tham ᪐᪑᪒᪓᪔᪕᪖᪗᪘᪙
  6992,
  // Balinese ᭐᭑᭒᭓᭔᭕᭖᭗᭘᭙
  7088,
  // Sundanese ᮰᮱᮲᮳᮴᮵᮶᮷᮸᮹
  7232,
  // Lepcha ᱀᱁᱂᱃᱄᱅᱆᱇᱈᱉
  7248,
  // Ol Chiki ᱐᱑᱒᱓᱔᱕᱖᱗᱘᱙
  // Fullwidth (CJK context)
  65296,
  // Fullwidth ０１２３４５６７８９
  // Mathematical digit variants (Unicode math block)
  120782,
  // Mathematical Bold
  120792,
  // Mathematical Double-Struck
  120802,
  // Mathematical Sans-Serif
  120812,
  // Mathematical Sans-Serif Bold
  120822,
  // Mathematical Monospace
  // Other scripts
  66720,
  // Osmanya 𐒠𐒡𐒢𐒣𐒤𐒥𐒦𐒧𐒨𐒩
  68912,
  // Hanifi Rohingya 𐴰𐴱𐴲𐴳𐴴𐴵𐴶𐴷𐴸𐴹
  69734,
  // Brahmi 𑁦𑁧𑁨𑁩𑁪𑁫𑁬𑁭𑁮𑁯
  69872,
  // Sora Sompeng 𑃰𑃱𑃲𑃳𑃴𑃵𑃶𑃷𑃸𑃹
  69942,
  // Chakma 𑄶𑄷𑄸𑄹𑄺𑄻𑄼𑄽𑄾𑄿
  70096,
  // Sharada 𑇐𑇑𑇒𑇓𑇔𑇕𑇖𑇗𑇘𑇙
  70384,
  // Khudawadi 𑋰𑋱𑋲𑋳𑋴𑋵𑋶𑋷𑋸𑋹
  70736,
  // Newa 𑑐𑑑𑑒𑑓𑑔𑑕𑑖𑑗𑑘𑑙
  70864,
  // Tirhuta 𑓐𑓑𑓒𑓓𑓔𑓕𑓖𑓗𑓘𑓙
  71248,
  // Modi 𑙐𑙑𑙒𑙓𑙔𑙕𑙖𑙗𑙘𑙙
  71360,
  // Takri 𑛀𑛁𑛂𑛃𑛄𑛅𑛆𑛇𑛈𑛉
  71472,
  // Ahom 𑜰𑜱𑜲𑜳𑜴𑜵𑜶𑜷𑜸𑜹
  71904,
  // Warang Citi 𑣠𑣡𑣢𑣣𑣤𑣥𑣦𑣧𑣨𑣩
  72016,
  // Dives Akuru 𑥐𑥑𑥒𑥓𑥔𑥕𑥖𑥗𑥘𑥙
  72688,
  // Khitan Small Script 𑯰𑯱𑯲𑯳𑯴𑯵𑯶𑯷𑯸𑯹
  72784,
  // Bhaiksuki 𑱐𑱑𑱒𑱓𑱔𑱕𑱖𑱗𑱘𑱙
  73040,
  // Masaram Gondi 𑵐𑵑𑵒𑵓𑵔𑵕𑵖𑵗𑵘𑵙
  73120,
  // Gunjala Gondi 𑶠𑶡𑶢𑶣𑶤𑶥𑶦𑶧𑶨𑶩
  73552,
  // Kawi 𑽐𑽑𑽒𑽓𑽔𑽕𑽖𑽗𑽘𑽙
  92768,
  // Mro 𖩠𖩡𖩢𖩣𖩤𖩥𖩦𖩧𖩨𖩩
  92864,
  // Tangsa 𖫀𖫁𖫂𖫃𖫄𖫅𖫆𖫇𖫈𖫉
  93008,
  // Pahawh Hmong 𖭐𖭑𖭒𖭓𖭔𖭕𖭖𖭗𖭘𖭙
  123200,
  // Nyiakeng Puachue Hmong 𞅀𞅁𞅂𞅃𞅄𞅅𞅆𞅇𞅈𞅉
  123632,
  // Wancho 𞋰𞋱𞋲𞋳𞋴𞋵𞋶𞋷𞋸𞋹
  124144,
  // Nag Mundari 𞓰𞓱𞓲𞓳𞓴𞓵𞓶𞓷𞓸𞓹
  125264,
  // Adlam 𞥐𞥑𞥒𞥓𞥔𞥕𞥖𞥗𞥘𞥙
  130032
  // Segmented digit symbols 🯰🯱🯲🯳🯴🯵🯶🯷🯸🯹
];
var NOT_DIGIT = 255;
var HIGH_MAP = /* @__PURE__ */ new Map();
var LOW_MAX = 65535;
var LOW_MIN = 1632;
var TABLE_OFFSET = LOW_MIN;
var TABLE_SIZE = LOW_MAX - LOW_MIN + 1;
var TABLE = new Uint8Array(TABLE_SIZE).fill(NOT_DIGIT);
for (const zero of SCRIPT_ZEROS) {
  for (let d = 0; d < 10; d++) {
    const cp = zero + d;
    if (cp <= LOW_MAX) {
      TABLE[cp - TABLE_OFFSET] = d;
    } else {
      HIGH_MAP.set(cp, d);
    }
  }
}

// node_modules/anynum/anynum.js
var CHAR_0 = 48;
var CHAR_9 = 57;
var CHAR_MINUS = 45;
var MINUS_SET = /* @__PURE__ */ new Set([8722, 65293, 65123]);
function anynum(str) {
  if (typeof str !== "string") return str;
  const len = str.length;
  if (len === 0) return str;
  let firstHit = -1;
  for (let i = 0; i < len; i++) {
    const cc = str.charCodeAt(i);
    if (cc >= CHAR_0 && cc <= CHAR_9 || cc === CHAR_MINUS) continue;
    if (cc < TABLE_OFFSET) {
      if (MINUS_SET.has(cc)) {
        firstHit = i;
        break;
      }
      continue;
    }
    if (cc >= 55296 && cc <= 56319) {
      if (i + 1 < len) {
        const low = str.charCodeAt(i + 1);
        if (low >= 56320 && low <= 57343) {
          const cp = 65536 + (cc - 55296 << 10) + (low - 56320);
          if (HIGH_MAP.has(cp)) {
            firstHit = i;
            break;
          }
        }
      }
      continue;
    }
    if (TABLE[cc - TABLE_OFFSET] !== NOT_DIGIT || MINUS_SET.has(cc)) {
      firstHit = i;
      break;
    }
  }
  if (firstHit === -1) return str;
  const chars = [];
  if (firstHit > 0) chars.push(str.slice(0, firstHit));
  for (let i = firstHit; i < len; i++) {
    const cc = str.charCodeAt(i);
    if (cc >= CHAR_0 && cc <= CHAR_9 || cc === CHAR_MINUS) {
      chars.push(str[i]);
      continue;
    }
    if (cc < TABLE_OFFSET) {
      chars.push(MINUS_SET.has(cc) ? "-" : str[i]);
      continue;
    }
    if (cc >= 55296 && cc <= 56319) {
      if (i + 1 < len) {
        const low = str.charCodeAt(i + 1);
        if (low >= 56320 && low <= 57343) {
          const cp = 65536 + (cc - 55296 << 10) + (low - 56320);
          const d2 = HIGH_MAP.get(cp);
          if (d2 !== void 0) {
            chars.push(String.fromCharCode(d2 + 48));
            i++;
            continue;
          }
        }
      }
      chars.push(str[i]);
      continue;
    }
    if (MINUS_SET.has(cc)) {
      chars.push("-");
      continue;
    }
    const d = TABLE[cc - TABLE_OFFSET];
    chars.push(d !== NOT_DIGIT ? String.fromCharCode(d + 48) : str[i]);
  }
  return chars.join("");
}
var anynum_default = anynum;

// node_modules/strnum/strnum.js
var hexRegex = /^[-+]?0x[a-fA-F0-9]+$/;
var binRegex = /^0b[01]+$/;
var octRegex = /^0o[0-7]+$/;
var numRegex = /^([\-\+])?(0*)([0-9]*(\.[0-9]*)?)$/;
var consider = {
  hex: true,
  binary: false,
  octal: false,
  leadingZeros: true,
  decimalPoint: ".",
  eNotation: true,
  //skipLike: /regex/,
  infinity: "original",
  // "null", "infinity" (Infinity type), "string" ("Infinity" (the string literal))
  unicode: false
};
function toNumber(str, options = {}) {
  options = Object.assign({}, consider, options);
  if (!str || typeof str !== "string") return str;
  let trimmedStr = str.trim();
  if (trimmedStr.length === 0) return str;
  else if (options.skipLike !== void 0 && options.skipLike.test(trimmedStr)) return str;
  else if (trimmedStr === "0") return 0;
  if (options.unicode) {
    trimmedStr = anynum_default(trimmedStr);
    if (trimmedStr === "0") return 0;
  }
  if (options.hex && hexRegex.test(trimmedStr)) {
    return parse_int(trimmedStr, 16);
  } else if (options.binary && binRegex.test(trimmedStr)) {
    return parse_int(trimmedStr, 2);
  } else if (options.octal && octRegex.test(trimmedStr)) {
    return parse_int(trimmedStr, 8);
  } else if (!isFinite(trimmedStr)) {
    const num = Number(trimmedStr);
    if (Number.isNaN(num)) return str;
    return handleInfinity(str, num, options);
  } else if (trimmedStr.includes("e") || trimmedStr.includes("E")) {
    return resolveEnotation(str, trimmedStr, options);
  } else {
    const match = numRegex.exec(trimmedStr);
    if (match) {
      const sign = match[1] || "";
      const leadingZeros = match[2];
      let numTrimmedByZeros = trimZeros(match[3]);
      const decimalAdjacentToLeadingZeros = sign ? (
        // 0., -00., 000.
        trimmedStr[leadingZeros.length + 1] === "."
      ) : trimmedStr[leadingZeros.length] === ".";
      if (!options.leadingZeros && (leadingZeros.length > 1 || leadingZeros.length === 1 && !decimalAdjacentToLeadingZeros)) {
        return str;
      } else {
        const num = Number(trimmedStr);
        const parsedStr = String(num);
        if (num === 0) return num;
        if (parsedStr.search(/[eE]/) !== -1) {
          if (options.eNotation) return num;
          else return str;
        } else if (trimmedStr.indexOf(".") !== -1) {
          if (parsedStr === "0") return num;
          else if (parsedStr === numTrimmedByZeros) return num;
          else if (parsedStr === `${sign}${numTrimmedByZeros}`) return num;
          else return str;
        }
        let n = leadingZeros ? numTrimmedByZeros : trimmedStr;
        if (leadingZeros) {
          return n === parsedStr || sign + n === parsedStr ? num : str;
        } else {
          return n === parsedStr || n === sign + parsedStr ? num : str;
        }
      }
    } else {
      return str;
    }
  }
}
var eNotationRegx = /^([-+])?(0*)(\d*(\.\d*)?[eE][-\+]?\d+)$/;
function resolveEnotation(str, trimmedStr, options) {
  if (!options.eNotation) return str;
  const notation = trimmedStr.match(eNotationRegx);
  if (notation) {
    let sign = notation[1] || "";
    const eChar = notation[3].indexOf("e") === -1 ? "E" : "e";
    const leadingZeros = notation[2];
    const eAdjacentToLeadingZeros = sign ? (
      // 0E.
      trimmedStr[leadingZeros.length + 1] === eChar
    ) : trimmedStr[leadingZeros.length] === eChar;
    if (leadingZeros.length > 1 && eAdjacentToLeadingZeros) return str;
    else if (leadingZeros.length === 1 && (notation[3].startsWith(`.${eChar}`) || notation[3][0] === eChar)) {
      return Number(trimmedStr);
    } else if (leadingZeros.length > 0) {
      if (options.leadingZeros && !eAdjacentToLeadingZeros) {
        return Number(trimmedStr);
      } else return str;
    } else {
      return Number(trimmedStr);
    }
  } else {
    return str;
  }
}
function trimZeros(numStr) {
  if (numStr && numStr.indexOf(".") !== -1) {
    let end = numStr.length;
    while (end > 0 && numStr.charCodeAt(end - 1) === 48) end--;
    numStr = numStr.slice(0, end);
    if (numStr === ".") numStr = "0";
    else if (numStr[0] === ".") numStr = "0" + numStr;
    else if (numStr[numStr.length - 1] === ".") numStr = numStr.substring(0, numStr.length - 1);
    return numStr;
  }
  return numStr;
}
function parse_int(numStr, base) {
  const str = numStr.trim();
  if (base === 2 || base === 8) numStr = str.substring(2);
  if (parseInt) return parseInt(numStr, base);
  else if (Number.parseInt) return Number.parseInt(numStr, base);
  else if (window && window.parseInt) return window.parseInt(numStr, base);
  else throw new Error("parseInt, Number.parseInt, window.parseInt are not supported");
}
function handleInfinity(str, num, options) {
  const isPositive = num === Infinity;
  switch (options.infinity.toLowerCase()) {
    case "null":
      return null;
    case "infinity":
      return num;
    // Return Infinity or -Infinity
    case "string":
      return isPositive ? "Infinity" : "-Infinity";
    case "original":
    default:
      return str;
  }
}

// node_modules/fast-xml-parser/src/ignoreAttributes.js
function getIgnoreAttributesFn(ignoreAttributes) {
  if (typeof ignoreAttributes === "function") {
    return ignoreAttributes;
  }
  if (Array.isArray(ignoreAttributes)) {
    return (attrName) => {
      for (const pattern of ignoreAttributes) {
        if (typeof pattern === "string" && attrName === pattern) {
          return true;
        }
        if (pattern instanceof RegExp && pattern.test(attrName)) {
          return true;
        }
      }
    };
  }
  return () => false;
}

// node_modules/path-expression-matcher/src/Expression.js
var Expression = class {
  /**
   * Create a new Expression
   * @param {string} pattern - Pattern string (e.g., "root.users.user", "..user[id]")
   * @param {Object} options - Configuration options
   * @param {string} options.separator - Path separator (default: '.')
   */
  constructor(pattern, options = {}, data) {
    this.pattern = pattern;
    this.separator = options.separator || ".";
    this.segments = this._parse(pattern);
    this.data = data;
    this._hasDeepWildcard = this.segments.some((seg) => seg.type === "deep-wildcard");
    this._hasAttributeCondition = this.segments.some((seg) => seg.attrName !== void 0);
    this._hasPositionSelector = this.segments.some((seg) => seg.position !== void 0);
  }
  /**
   * Parse pattern string into segments
   * @private
   * @param {string} pattern - Pattern to parse
   * @returns {Array} Array of segment objects
   */
  _parse(pattern) {
    const segments = [];
    let i = 0;
    let currentPart = "";
    while (i < pattern.length) {
      if (pattern[i] === this.separator) {
        if (i + 1 < pattern.length && pattern[i + 1] === this.separator) {
          if (currentPart.trim()) {
            segments.push(this._parseSegment(currentPart.trim()));
            currentPart = "";
          }
          segments.push({ type: "deep-wildcard" });
          i += 2;
        } else {
          if (currentPart.trim()) {
            segments.push(this._parseSegment(currentPart.trim()));
          }
          currentPart = "";
          i++;
        }
      } else {
        currentPart += pattern[i];
        i++;
      }
    }
    if (currentPart.trim()) {
      segments.push(this._parseSegment(currentPart.trim()));
    }
    return segments;
  }
  /**
   * Parse a single segment
   * @private
   * @param {string} part - Segment string (e.g., "user", "ns::user", "user[id]", "ns::user:first")
   * @returns {Object} Segment object
   */
  _parseSegment(part) {
    const segment = { type: "tag" };
    let bracketContent = null;
    let withoutBrackets = part;
    const bracketMatch = part.match(/^([^\[]+)(\[[^\]]*\])(.*)$/);
    if (bracketMatch) {
      withoutBrackets = bracketMatch[1] + bracketMatch[3];
      if (bracketMatch[2]) {
        const content = bracketMatch[2].slice(1, -1);
        if (content) {
          bracketContent = content;
        }
      }
    }
    let namespace = void 0;
    let tagAndPosition = withoutBrackets;
    if (withoutBrackets.includes("::")) {
      const nsIndex = withoutBrackets.indexOf("::");
      namespace = withoutBrackets.substring(0, nsIndex).trim();
      tagAndPosition = withoutBrackets.substring(nsIndex + 2).trim();
      if (!namespace) {
        throw new Error(`Invalid namespace in pattern: ${part}`);
      }
    }
    let tag = void 0;
    let positionMatch = null;
    if (tagAndPosition.includes(":")) {
      const colonIndex = tagAndPosition.lastIndexOf(":");
      const tagPart = tagAndPosition.substring(0, colonIndex).trim();
      const posPart = tagAndPosition.substring(colonIndex + 1).trim();
      const isPositionKeyword = ["first", "last", "odd", "even"].includes(posPart) || /^nth\(\d+\)$/.test(posPart);
      if (isPositionKeyword) {
        tag = tagPart;
        positionMatch = posPart;
      } else {
        tag = tagAndPosition;
      }
    } else {
      tag = tagAndPosition;
    }
    if (!tag) {
      throw new Error(`Invalid segment pattern: ${part}`);
    }
    segment.tag = tag;
    if (namespace) {
      segment.namespace = namespace;
    }
    if (bracketContent) {
      if (bracketContent.includes("=")) {
        const eqIndex = bracketContent.indexOf("=");
        segment.attrName = bracketContent.substring(0, eqIndex).trim();
        segment.attrValue = bracketContent.substring(eqIndex + 1).trim();
      } else {
        segment.attrName = bracketContent.trim();
      }
    }
    if (positionMatch) {
      const nthMatch = positionMatch.match(/^nth\((\d+)\)$/);
      if (nthMatch) {
        segment.position = "nth";
        segment.positionValue = parseInt(nthMatch[1], 10);
      } else {
        segment.position = positionMatch;
      }
    }
    return segment;
  }
  /**
   * Get the number of segments
   * @returns {number}
   */
  get length() {
    return this.segments.length;
  }
  /**
   * Check if expression contains deep wildcard
   * @returns {boolean}
   */
  hasDeepWildcard() {
    return this._hasDeepWildcard;
  }
  /**
   * Check if expression has attribute conditions
   * @returns {boolean}
   */
  hasAttributeCondition() {
    return this._hasAttributeCondition;
  }
  /**
   * Check if expression has position selectors
   * @returns {boolean}
   */
  hasPositionSelector() {
    return this._hasPositionSelector;
  }
  /**
   * Get string representation
   * @returns {string}
   */
  toString() {
    return this.pattern;
  }
};

// node_modules/path-expression-matcher/src/ExpressionSet.js
var ExpressionSet = class {
  constructor() {
    this._byDepthAndTag = /* @__PURE__ */ new Map();
    this._wildcardByDepth = /* @__PURE__ */ new Map();
    this._deepWildcards = [];
    this._deepByTerminalTag = /* @__PURE__ */ new Map();
    this._patterns = /* @__PURE__ */ new Set();
    this._sealed = false;
  }
  /**
   * Add an Expression to the set.
   * Duplicate patterns (same pattern string) are silently ignored.
   *
   * @param {import('./Expression.js').default} expression - A pre-constructed Expression instance
   * @returns {this} for chaining
   * @throws {TypeError} if called after seal()
   *
   * @example
   * set.add(new Expression('root.users.user'));
   * set.add(new Expression('..script'));
   */
  add(expression) {
    if (this._sealed) {
      throw new TypeError(
        "ExpressionSet is sealed. Create a new ExpressionSet to add more expressions."
      );
    }
    if (this._patterns.has(expression.pattern)) return this;
    this._patterns.add(expression.pattern);
    if (expression.hasDeepWildcard()) {
      const lastSeg2 = expression.segments[expression.segments.length - 1];
      if (lastSeg2 && lastSeg2.type !== "deep-wildcard" && lastSeg2.tag !== "*") {
        const tag2 = lastSeg2.tag;
        if (!this._deepByTerminalTag.has(tag2)) this._deepByTerminalTag.set(tag2, []);
        this._deepByTerminalTag.get(tag2).push(expression);
      } else {
        this._deepWildcards.push(expression);
      }
      return this;
    }
    const depth = expression.length;
    const lastSeg = expression.segments[expression.segments.length - 1];
    const tag = lastSeg?.tag;
    if (!tag || tag === "*") {
      if (!this._wildcardByDepth.has(depth)) this._wildcardByDepth.set(depth, []);
      this._wildcardByDepth.get(depth).push(expression);
    } else {
      const key = `${depth}:${tag}`;
      if (!this._byDepthAndTag.has(key)) this._byDepthAndTag.set(key, []);
      this._byDepthAndTag.get(key).push(expression);
    }
    return this;
  }
  /**
   * Add multiple expressions at once.
   *
   * @param {import('./Expression.js').default[]} expressions - Array of Expression instances
   * @returns {this} for chaining
   *
   * @example
   * set.addAll([
   *   new Expression('root.users.user'),
   *   new Expression('root.config.setting'),
   * ]);
   */
  addAll(expressions) {
    for (const expr of expressions) this.add(expr);
    return this;
  }
  /**
   * Check whether a pattern string is already present in the set.
   *
   * @param {import('./Expression.js').default} expression
   * @returns {boolean}
   */
  has(expression) {
    return this._patterns.has(expression.pattern);
  }
  /**
   * Number of expressions in the set.
   * @type {number}
   */
  get size() {
    return this._patterns.size;
  }
  /**
   * Seal the set against further modifications.
   * Useful to prevent accidental mutations after config is built.
   * Calling add() or addAll() on a sealed set throws a TypeError.
   *
   * @returns {this}
   */
  seal() {
    this._sealed = true;
    return this;
  }
  /**
   * Whether the set has been sealed.
   * @type {boolean}
   */
  get isSealed() {
    return this._sealed;
  }
  /**
   * Test whether the matcher's current path matches any expression in the set.
   *
   * Evaluation order (cheapest → most expensive):
   *  1. Exact depth + tag bucket  — O(1) lookup, typically 0–2 expressions
   *  2. Depth-only wildcard bucket — O(1) lookup, rare
   *  3. Deep-wildcard list         — always checked, but usually small
   *
   * @param {import('./Matcher.js').default} matcher - Matcher instance (or readOnly view)
   * @returns {boolean} true if any expression matches the current path
   *
   * @example
   * if (stopNodes.matchesAny(matcher)) {
   *   // handle stop node
   * }
   */
  matchesAny(matcher) {
    return this.findMatch(matcher) !== null;
  }
  /**
  * Find and return the first Expression that matches the matcher's current path.
  *
  * Uses the same evaluation order as matchesAny (cheapest → most expensive):
  *  1. Exact depth + tag bucket
  *  2. Depth-only wildcard bucket
  *  3. Deep-wildcard list
  *
  * @param {import('./Matcher.js').default} matcher - Matcher instance (or readOnly view)
  * @returns {import('./Expression.js').default | null} the first matching Expression, or null
  *
  * @example
  * const expr = stopNodes.findMatch(matcher);
  * if (expr) {
  *   // access expr.config, expr.pattern, etc.
  * }
  */
  findMatch(matcher) {
    const depth = matcher.getDepth();
    const tag = matcher.getCurrentTag();
    const exactKey = `${depth}:${tag}`;
    const exactBucket = this._byDepthAndTag.get(exactKey);
    if (exactBucket) {
      for (let i = 0; i < exactBucket.length; i++) {
        if (matcher.matches(exactBucket[i])) return exactBucket[i];
      }
    }
    const wildcardBucket = this._wildcardByDepth.get(depth);
    if (wildcardBucket) {
      for (let i = 0; i < wildcardBucket.length; i++) {
        if (matcher.matches(wildcardBucket[i])) return wildcardBucket[i];
      }
    }
    const deepBucket = this._deepByTerminalTag.get(tag);
    if (deepBucket) {
      for (let i = 0; i < deepBucket.length; i++) {
        if (matcher.matches(deepBucket[i])) return deepBucket[i];
      }
    }
    for (let i = 0; i < this._deepWildcards.length; i++) {
      if (matcher.matches(this._deepWildcards[i])) return this._deepWildcards[i];
    }
    return null;
  }
};

// node_modules/path-expression-matcher/src/Matcher.js
var MatcherView = class {
  /**
   * @param {Matcher} matcher - The parent Matcher instance to read from.
   */
  constructor(matcher) {
    this._matcher = matcher;
  }
  /**
   * Get the path separator used by the parent matcher.
   * @returns {string}
   */
  get separator() {
    return this._matcher.separator;
  }
  /**
   * Get current tag name.
   * @returns {string|undefined}
   */
  getCurrentTag() {
    const path = this._matcher.path;
    return path.length > 0 ? path[path.length - 1].tag : void 0;
  }
  /**
   * Get current namespace.
   * @returns {string|undefined}
   */
  getCurrentNamespace() {
    const path = this._matcher.path;
    return path.length > 0 ? path[path.length - 1].namespace : void 0;
  }
  /**
   * Get current node's attribute value.
   * @param {string} attrName
   * @returns {*}
   */
  getAttrValue(attrName) {
    const path = this._matcher.path;
    if (path.length === 0) return void 0;
    return path[path.length - 1].values?.[attrName];
  }
  /**
   * Check if current node has an attribute.
   * @param {string} attrName
   * @returns {boolean}
   */
  hasAttr(attrName) {
    const path = this._matcher.path;
    if (path.length === 0) return false;
    const current = path[path.length - 1];
    return current.values !== void 0 && attrName in current.values;
  }
  /**
   * Get the value of a "kept" attribute from the nearest ancestor (or
   * current node) that declared it via `push(tag, attrs, ns, { keep: [...] })`.
   * @param {string} attrName
   * @returns {*}
   */
  getAnyParentAttr(attrName) {
    return this._matcher.getAnyParentAttr(attrName);
  }
  /**
   * Check whether any ancestor (or the current node) kept the given
   * attribute via `push(tag, attrs, ns, { keep: [...] })`.
   * @param {string} attrName
   * @returns {boolean}
   */
  hasAnyParentAttr(attrName) {
    return this._matcher.hasAnyParentAttr(attrName);
  }
  /**
   * Get current node's sibling position (child index in parent).
   * @returns {number}
   */
  getPosition() {
    const path = this._matcher.path;
    if (path.length === 0) return -1;
    return path[path.length - 1].position ?? 0;
  }
  /**
   * Get current node's repeat counter (occurrence count of this tag name).
   * @returns {number}
   */
  getCounter() {
    const path = this._matcher.path;
    if (path.length === 0) return -1;
    return path[path.length - 1].counter ?? 0;
  }
  /**
   * Get current node's sibling index (alias for getPosition).
   * @returns {number}
   * @deprecated Use getPosition() or getCounter() instead
   */
  getIndex() {
    return this.getPosition();
  }
  /**
   * Get current path depth.
   * @returns {number}
   */
  getDepth() {
    return this._matcher.path.length;
  }
  /**
   * Get path as string.
   * @param {string} [separator] - Optional separator (uses default if not provided)
   * @param {boolean} [includeNamespace=true]
   * @returns {string}
   */
  toString(separator, includeNamespace = true) {
    return this._matcher.toString(separator, includeNamespace);
  }
  /**
   * Get path as array of tag names.
   * @returns {string[]}
   */
  toArray() {
    return this._matcher.path.map((n) => n.tag);
  }
  /**
   * Match current path against an Expression.
   * @param {Expression} expression
   * @returns {boolean}
   */
  matches(expression) {
    return this._matcher.matches(expression);
  }
  /**
   * Match any expression in the given set against the current path.
   * @param {ExpressionSet} exprSet
   * @returns {boolean}
   */
  matchesAny(exprSet) {
    return exprSet.matchesAny(this._matcher);
  }
};
var Matcher = class {
  /**
   * Create a new Matcher.
   * @param {Object} [options={}]
   * @param {string} [options.separator='.'] - Default path separator
   */
  constructor(options = {}) {
    this.separator = options.separator || ".";
    this.path = [];
    this.siblingStacks = [];
    this._pathStringCache = null;
    this._view = new MatcherView(this);
    this._keptAttrs = [];
  }
  /**
   * Push a new tag onto the path.
   * @param {string} tagName
   * @param {Object|null} [attrValues=null]
   * @param {string|null} [namespace=null]
   * @param {Object|null} [options=null]
   * @param {string[]} [options.keep] - Names of attributes (from attrValues)
   */
  push(tagName, attrValues = null, namespace = null, options = null) {
    this._pathStringCache = null;
    if (this.path.length > 0) {
      this.path[this.path.length - 1].values = void 0;
    }
    const currentLevel = this.path.length;
    let level = this.siblingStacks[currentLevel];
    if (!level) {
      level = { counts: /* @__PURE__ */ new Map(), total: 0 };
      this.siblingStacks[currentLevel] = level;
    }
    const siblingKey = namespace ? `${namespace}:${tagName}` : tagName;
    const counter = level.counts.get(siblingKey) || 0;
    const position = level.total;
    level.counts.set(siblingKey, counter + 1);
    level.total++;
    const node = {
      tag: tagName,
      position,
      counter
    };
    if (namespace !== null && namespace !== void 0) {
      node.namespace = namespace;
    }
    if (attrValues !== null && attrValues !== void 0) {
      node.values = attrValues;
    }
    this.path.push(node);
    const depth = this.path.length;
    const keep = options !== null ? options.keep : null;
    if (keep !== null && keep !== void 0 && keep.length > 0 && attrValues) {
      for (let i = 0; i < keep.length; i++) {
        const name = keep[i];
        if (attrValues[name] !== void 0) {
          this._keptAttrs.push({ depth, name, value: attrValues[name] });
        }
      }
    }
  }
  /**
   * Pop the last tag from the path.
   * @returns {Object|undefined} The popped node
   */
  pop() {
    if (this.path.length === 0) return void 0;
    this._pathStringCache = null;
    const node = this.path.pop();
    if (this.siblingStacks.length > this.path.length + 1) {
      this.siblingStacks.length = this.path.length + 1;
    }
    const poppedDepth = this.path.length + 1;
    while (this._keptAttrs.length > 0 && this._keptAttrs[this._keptAttrs.length - 1].depth >= poppedDepth) {
      this._keptAttrs.pop();
    }
    return node;
  }
  /**
   * Update current node's attribute values.
   * Useful when attributes are parsed after push.
   * @param {Object} attrValues
   */
  updateCurrent(attrValues) {
    if (this.path.length > 0) {
      const current = this.path[this.path.length - 1];
      if (attrValues !== null && attrValues !== void 0) {
        current.values = attrValues;
      }
    }
  }
  /**
   * Get current tag name.
   * @returns {string|undefined}
   */
  getCurrentTag() {
    return this.path.length > 0 ? this.path[this.path.length - 1].tag : void 0;
  }
  /**
   * Get current namespace.
   * @returns {string|undefined}
   */
  getCurrentNamespace() {
    return this.path.length > 0 ? this.path[this.path.length - 1].namespace : void 0;
  }
  /**
   * Get current node's attribute value.
   * @param {string} attrName
   * @returns {*}
   */
  getAttrValue(attrName) {
    if (this.path.length === 0) return void 0;
    return this.path[this.path.length - 1].values?.[attrName];
  }
  /**
   * Check if current node has an attribute.
   * @param {string} attrName
   * @returns {boolean}
   */
  hasAttr(attrName) {
    if (this.path.length === 0) return false;
    const current = this.path[this.path.length - 1];
    return current.values !== void 0 && attrName in current.values;
  }
  /**
   * Get the value of a "kept" attribute from the nearest ancestor (or
   * current node) that declared it via `push(tag, attrs, ns, { keep: [...] })`.
   * Unlike getAttrValue(), this works regardless of how deep the path has
   * gone since the attribute was pushed — but only for attribute names that
   * were explicitly marked with `keep` at push time. Cost is proportional to
   * the number of currently-kept attributes (typically 0-3), not path depth.
   * @param {string} attrName
   * @returns {*} the value, or undefined if no ancestor kept this attribute
   */
  getAnyParentAttr(attrName) {
    const kept = this._keptAttrs;
    for (let i = kept.length - 1; i >= 0; i--) {
      if (kept[i].name === attrName) return kept[i].value;
    }
    return void 0;
  }
  /**
   * Check whether any ancestor (or the current node) kept the given
   * attribute via `push(tag, attrs, ns, { keep: [...] })`.
   * @param {string} attrName
   * @returns {boolean}
   */
  hasAnyParentAttr(attrName) {
    const kept = this._keptAttrs;
    for (let i = kept.length - 1; i >= 0; i--) {
      if (kept[i].name === attrName) return true;
    }
    return false;
  }
  /**
   * Get current node's sibling position (child index in parent).
   * @returns {number}
   */
  getPosition() {
    if (this.path.length === 0) return -1;
    return this.path[this.path.length - 1].position ?? 0;
  }
  /**
   * Get current node's repeat counter (occurrence count of this tag name).
   * @returns {number}
   */
  getCounter() {
    if (this.path.length === 0) return -1;
    return this.path[this.path.length - 1].counter ?? 0;
  }
  /**
   * Get current node's sibling index (alias for getPosition).
   * @returns {number}
   * @deprecated Use getPosition() or getCounter() instead
   */
  getIndex() {
    return this.getPosition();
  }
  /**
   * Get current path depth.
   * @returns {number}
   */
  getDepth() {
    return this.path.length;
  }
  /**
   * Get path as string.
   * @param {string} [separator] - Optional separator (uses default if not provided)
   * @param {boolean} [includeNamespace=true]
   * @returns {string}
   */
  toString(separator, includeNamespace = true) {
    const sep2 = separator || this.separator;
    const isDefault = sep2 === this.separator && includeNamespace === true;
    if (isDefault) {
      if (this._pathStringCache !== null) {
        return this._pathStringCache;
      }
      const result = this.path.map(
        (n) => n.namespace ? `${n.namespace}:${n.tag}` : n.tag
      ).join(sep2);
      this._pathStringCache = result;
      return result;
    }
    return this.path.map(
      (n) => includeNamespace && n.namespace ? `${n.namespace}:${n.tag}` : n.tag
    ).join(sep2);
  }
  /**
   * Get path as array of tag names.
   * @returns {string[]}
   */
  toArray() {
    return this.path.map((n) => n.tag);
  }
  /**
   * Reset the path to empty.
   */
  reset() {
    this._pathStringCache = null;
    this.path = [];
    this.siblingStacks = [];
    this._keptAttrs = [];
  }
  /**
   * Match current path against an Expression.
   * @param {Expression} expression
   * @returns {boolean}
   */
  matches(expression) {
    const segments = expression.segments;
    if (segments.length === 0) {
      return false;
    }
    if (expression.hasDeepWildcard()) {
      return this._matchWithDeepWildcard(segments);
    }
    return this._matchSimple(segments);
  }
  /**
   * @private
   */
  _matchSimple(segments) {
    if (this.path.length !== segments.length) {
      return false;
    }
    for (let i = 0; i < segments.length; i++) {
      if (!this._matchSegment(segments[i], this.path[i], i === this.path.length - 1)) {
        return false;
      }
    }
    return true;
  }
  /**
   * @private
   */
  _matchWithDeepWildcard(segments) {
    let pathIdx = this.path.length - 1;
    let segIdx = segments.length - 1;
    while (segIdx >= 0 && pathIdx >= 0) {
      const segment = segments[segIdx];
      if (segment.type === "deep-wildcard") {
        segIdx--;
        if (segIdx < 0) {
          return true;
        }
        const nextSeg = segments[segIdx];
        let found = false;
        for (let i = pathIdx; i >= 0; i--) {
          if (this._matchSegment(nextSeg, this.path[i], i === this.path.length - 1)) {
            pathIdx = i - 1;
            segIdx--;
            found = true;
            break;
          }
        }
        if (!found) {
          return false;
        }
      } else {
        if (!this._matchSegment(segment, this.path[pathIdx], pathIdx === this.path.length - 1)) {
          return false;
        }
        pathIdx--;
        segIdx--;
      }
    }
    return segIdx < 0;
  }
  /**
   * @private
   */
  _matchSegment(segment, node, isCurrentNode) {
    if (segment.tag !== "*" && segment.tag !== node.tag) {
      return false;
    }
    if (segment.namespace !== void 0) {
      if (segment.namespace !== "*" && segment.namespace !== node.namespace) {
        return false;
      }
    }
    if (segment.attrName !== void 0) {
      if (!isCurrentNode) {
        return false;
      }
      if (!node.values || !(segment.attrName in node.values)) {
        return false;
      }
      if (segment.attrValue !== void 0) {
        if (String(node.values[segment.attrName]) !== String(segment.attrValue)) {
          return false;
        }
      }
    }
    if (segment.position !== void 0) {
      if (!isCurrentNode) {
        return false;
      }
      const counter = node.counter ?? 0;
      if (segment.position === "first" && counter !== 0) {
        return false;
      } else if (segment.position === "odd" && counter % 2 !== 1) {
        return false;
      } else if (segment.position === "even" && counter % 2 !== 0) {
        return false;
      } else if (segment.position === "nth" && counter !== segment.positionValue) {
        return false;
      }
    }
    return true;
  }
  /**
   * Match any expression in the given set against the current path.
   * @param {ExpressionSet} exprSet
   * @returns {boolean}
   */
  matchesAny(exprSet) {
    return exprSet.matchesAny(this);
  }
  /**
   * Create a snapshot of current state.
   * @returns {Object}
   */
  snapshot() {
    return {
      path: this.path.map((node) => ({ ...node })),
      siblingStacks: this.siblingStacks.map((level) => level ? { counts: new Map(level.counts), total: level.total } : level),
      keptAttrs: this._keptAttrs.map((entry) => ({ ...entry }))
    };
  }
  /**
   * Restore state from snapshot.
   * @param {Object} snapshot
   */
  restore(snapshot) {
    this._pathStringCache = null;
    this.path = snapshot.path.map((node) => ({ ...node }));
    this.siblingStacks = snapshot.siblingStacks.map((level) => level ? { counts: new Map(level.counts), total: level.total } : level);
    this._keptAttrs = (snapshot.keptAttrs || []).map((entry) => ({ ...entry }));
  }
  /**
   * Return the read-only {@link MatcherView} for this matcher.
   *
   * The same instance is returned on every call — no allocation occurs.
   * It always reflects the current parser state and is safe to pass to
   * user callbacks without risk of accidental mutation.
   *
   * @returns {MatcherView}
   *
   * @example
   * const view = matcher.readOnly();
   * // pass view to callbacks — it stays in sync automatically
   * view.matches(expr);       // ✓
   * view.getCurrentTag();     // ✓
   * // view.push(...)         // ✗ method does not exist — caught by TypeScript
   */
  readOnly() {
    return this._view;
  }
};

// node_modules/is-unsafe/src/contexts/html.js
var HTML_PATTERNS = [
  {
    id: "html-script-open",
    description: "<script opening tag",
    pattern: /<script[\s>/]/i
  },
  {
    id: "html-script-close",
    description: "</script closing tag",
    pattern: /<\/script[\s>]/i
  },
  {
    id: "html-javascript-protocol",
    description: "javascript: URI scheme (with optional whitespace/encoding)",
    // Handles j&#x61;vascript:, j\u0061vascript:, and whitespace variants
    pattern: /j[\t\n\r ]*a[\t\n\r ]*v[\t\n\r ]*a[\t\n\r ]*s[\t\n\r ]*c[\t\n\r ]*r[\t\n\r ]*i[\t\n\r ]*p[\t\n\r ]*t[\t\n\r ]*:/i
  },
  {
    id: "html-vbscript-protocol",
    description: "vbscript: URI scheme",
    pattern: /vbscript[\t\n\r ]*:/i
  },
  {
    id: "html-data-html",
    description: "data:text/html URI \u2014 can execute scripts in browsers",
    pattern: /data[\t\n\r ]*:[\t\n\r ]*text\/html/i
  },
  {
    id: "html-data-xhtml",
    description: "data:application/xhtml+xml URI",
    pattern: /data[\t\n\r ]*:[\t\n\r ]*application\/xhtml/i
  },
  {
    id: "html-data-svg",
    description: "data:image/svg+xml URI \u2014 can execute scripts",
    pattern: /data[\t\n\r ]*:[\t\n\r ]*image\/svg\+xml/i
  },
  {
    id: "html-inline-event-handler",
    description: "Inline event handler attributes: onclick=, onerror=, onload=, etc.",
    // Attribute position only: start of input, whitespace, `/`, a closing quote, or an entity for one.
    // `\b` alone also matches after `?`/`&` in URLs.
    pattern: /(?:^|[\s"'/<]|&(?:quot|apos|sol);?)on\w{1,30}\s*=/i
  },
  {
    id: "html-entity-obfuscated-script",
    description: "HTML-entity-encoded <script (e.g. &#x3C;script or &lt;script)",
    // Entities include optional trailing semicolon: &#x3C; or &#x3C (both valid in HTML5)
    pattern: /(?:&#x0*3[Cc];?|&#0*60;?|&lt;)\s*script/i
  },
  {
    id: "html-entity-obfuscated-javascript",
    description: 'HTML-entity-encoded javascript: (partial \u2014 catches common &#106; or &#x6a; for "j")',
    pattern: /(?:&#x0*6[Aa];?|&#0*106;?)\s*(?:&#x0*61;?|a)[\s\S]{0,80}script\s*:/i
  },
  {
    id: "html-style-expression",
    description: "CSS expression() \u2014 IE-era code execution in style attributes",
    pattern: /style[\s\S]{0,20}expression\s*\(/i
  },
  {
    id: "html-object-embed",
    description: "<object or <embed tags that can load active content",
    pattern: /<(?:object|embed)[\s>/]/i
  },
  {
    id: "html-base-tag",
    description: "<base href= \u2014 can hijack all relative URLs on a page",
    pattern: /<base[\s>]/i
  },
  {
    id: "html-meta-refresh",
    description: '<meta http-equiv="refresh" \u2014 can redirect users',
    pattern: /<meta[\s\S]{0,40}http-equiv[\s\S]{0,20}refresh/i
  },
  {
    id: "html-srcdoc",
    description: "srcdoc= attribute on iframes \u2014 embeds HTML that can run scripts",
    pattern: /srcdoc\s*=/i
  },
  {
    id: "html-iframe",
    description: "<iframe tag",
    pattern: /<iframe[\s>/]/i
  },
  {
    id: "html-form",
    description: "<form tag \u2014 can be used for phishing / credential harvesting injection",
    pattern: /<form[\s>/]/i
  }
];
var html_default = HTML_PATTERNS;

// node_modules/is-unsafe/src/contexts/xml.js
var XML_PATTERNS = [
  {
    id: "xml-cdata-injection",
    description: "CDATA section injection: <![CDATA[ breaks out of text node context",
    pattern: /<!\[CDATA\[/i
  },
  {
    id: "xml-cdata-close",
    description: "CDATA close sequence: ]]> can terminate an enclosing CDATA section",
    pattern: /\]\]>/
  },
  {
    id: "xml-processing-instruction",
    description: "XML processing instruction: <?xml-stylesheet or <?php etc.",
    pattern: /<\?(?:xml[\- ]|php|asp)/i
  },
  {
    id: "xml-doctype-injection",
    description: "DOCTYPE declaration embedded in content \u2014 can define entities",
    // Match <!DOCTYPE followed by end-of-string, whitespace, or [ (internal subset)
    pattern: /<!DOCTYPE(?:[\s[]|$)/i
  },
  {
    id: "xml-entity-system",
    description: "SYSTEM keyword \u2014 used in external entity declarations (XXE)",
    pattern: /\bSYSTEM\s+["']/i
  },
  {
    id: "xml-entity-public",
    description: "PUBLIC keyword \u2014 used in external entity declarations (XXE)",
    pattern: /\bPUBLIC\s+["']/i
  },
  {
    id: "xml-entity-declaration",
    description: "<!ENTITY declaration \u2014 defines entities, potential XXE or entity expansion",
    pattern: /<!ENTITY[\s%]/i
  },
  {
    id: "xml-billion-laughs",
    description: "Entity reference chaining / billion laughs: repeated &eX; style references",
    // Heuristic: 3+ consecutive entity refs suggests expansion attack
    pattern: /(?:&\w{1,20};){3,}/
  },
  {
    id: "xml-namespace-confusion",
    description: "xmlns: attribute injection \u2014 can redefine namespaces to confuse parsers",
    // pattern: /\bxmlns\s*(?::\w{1,40})?\s*=/i,
    pattern: /\bxmlns(?::\w{1,40})?\s*=/i
  },
  {
    id: "xml-comment-injection",
    description: "<!-- comment injection \u2014 can hide content from some parsers",
    pattern: /<!--/
  },
  {
    id: "xml-comment-close",
    description: "--> closes an enclosing XML comment",
    pattern: /-->/
  },
  {
    id: "xml-pi-close",
    description: "?> closes an enclosing processing instruction",
    pattern: /\?>/
  }
];
var xml_default = XML_PATTERNS;

// node_modules/is-unsafe/src/contexts/svg.js
var SVG_PATTERNS = [
  {
    id: "svg-script-element",
    description: "<script element inside SVG executes JavaScript",
    pattern: /<script[\s>/]/i
  },
  {
    id: "svg-xlink-href-javascript",
    description: "xlink:href with javascript: \u2014 classic SVG XSS via <a> or <use>",
    pattern: /xlink\s*:\s*href\s*=\s*["']?\s*javascript\s*:/i
  },
  {
    id: "svg-href-javascript",
    description: "href= with javascript: in SVG context (<a>, <animate>, etc.)",
    pattern: /href\s*=\s*["']?\s*javascript\s*:/i
  },
  {
    id: "svg-foreignobject",
    description: "<foreignObject embeds HTML inside SVG \u2014 can execute scripts",
    pattern: /<foreignObject[\s>/]/i
  },
  {
    id: "svg-use-external",
    description: "<use xlink:href or href pointing to external resource (non-fragment URL)",
    // Match <use with href= where the value starts with a non-# character (external URL)
    // [\"'][^#] catches quoted values not starting with #; [^\"'#\s>] catches unquoted
    pattern: /<use[\s\S]{0,60}(?:xlink\s*:\s*)?href\s*=\s*(?:["'][^#]|[^"'#\s>])/i
  },
  {
    id: "svg-animate-href",
    description: '<animate attributeName="href" \u2014 can dynamically change href to javascript:',
    pattern: /<animate[\s\S]{0,80}attributeName\s*=\s*["'][\s]*href["']/i
  },
  {
    id: "svg-animate-xlinkhref",
    description: '<animate attributeName="xlink:href"',
    pattern: /<animate[\s\S]{0,80}attributeName\s*=\s*["'][\s]*xlink\s*:\s*href["']/i
  },
  {
    id: "svg-set-javascript",
    description: '<set to="javascript:..." \u2014 sets an attribute to a javascript: URI',
    pattern: /<set[\s\S]{0,80}to\s*=\s*["']?\s*javascript\s*:/i
  },
  {
    id: "svg-event-handler",
    description: "SVG-specific event handler attributes: onload=, onerror=, onactivate=, etc.",
    // Attribute position only, including &quot; &apos; &sol; before on*=.
    pattern: /(?:^|[\s"'/<]|&(?:quot|apos|sol);?)on(?:load|error|activate|begin|end|repeat|focus|blur|click|mouse\w{1,20}|key\w{1,20})\s*=/i
  },
  {
    id: "svg-handler-generic",
    description: "Generic on* handler catch-all for SVG attributes",
    pattern: /(?:^|[\s"'/<]|&(?:quot|apos|sol);?)on\w{1,30}\s*=/i
  },
  {
    id: "svg-filter-feimage",
    description: "<feImage href= \u2014 filter primitive that can load external resources",
    pattern: /<feImage[\s\S]{0,80}(?:xlink\s*:\s*)?href\s*=/i
  },
  {
    id: "svg-image-external",
    description: "<image xlink:href with http/https or javascript protocol",
    pattern: /<image[\s\S]{0,80}(?:xlink\s*:\s*)?href\s*=\s*["']?\s*(?:https?|javascript)\s*:/i
  },
  {
    id: "svg-style-javascript",
    description: "style= attribute containing javascript: (e.g. background:url(javascript:...))",
    pattern: /style\s*=[\s\S]{0,60}javascript\s*:/i
  }
];
var svg_default = SVG_PATTERNS;

// node_modules/is-unsafe/src/contexts/sql.js
var SQL_PATTERNS = [
  {
    id: "sql-block-comment-open",
    description: "SQL block comment open: /* ... */ \u2014 unusual in legitimate user text",
    pattern: /\/\*/
  },
  {
    id: "sql-union-select",
    description: "UNION SELECT \u2014 most common SQL injection aggregation attack",
    pattern: /\bUNION\s{1,20}(?:ALL\s{1,20})?SELECT\b/i
  },
  {
    id: "sql-drop-table",
    description: "DROP TABLE \u2014 destructive DDL injection",
    pattern: /\bDROP\s{1,20}TABLE\b/i
  },
  {
    id: "sql-drop-database",
    description: "DROP DATABASE \u2014 destructive DDL injection",
    pattern: /\bDROP\s{1,20}DATABASE\b/i
  },
  {
    id: "sql-insert-into",
    description: "INSERT INTO \u2014 data injection",
    pattern: /\bINSERT\s{1,20}INTO\b/i
  },
  {
    id: "sql-delete-from",
    description: "DELETE FROM \u2014 data deletion injection",
    pattern: /\bDELETE\s{1,20}FROM\b/i
  },
  {
    id: "sql-update-set",
    description: "UPDATE ... SET \u2014 data modification injection",
    // Allows arbitrary content between UPDATE and SET (table name, alias, etc.)
    pattern: /\bUPDATE\b[\s\S]{1,60}\bSET\b/i
  },
  {
    id: "sql-exec-xp",
    description: "EXEC xp_ \u2014 MSSQL extended stored procedure execution",
    pattern: /\bEXEC(?:UTE)?\s{1,20}xp_/i
  },
  {
    id: "sql-tautology-string",
    description: `Classic string tautology: ' OR '1'='1 or " OR "1"="1"`,
    // Last quote is optional — injection may truncate it: ' OR '1'='1--
    pattern: /'\s{0,10}OR\s{0,10}'[^']{0,20}'\s*=\s*'[^']{0,20}/i
  },
  {
    id: "sql-tautology-numeric",
    description: "Numeric tautology: OR 1=1",
    pattern: /\bOR\s{1,10}1\s*=\s*1\b/i
  },
  {
    id: "sql-always-true-zero",
    description: "Numeric tautology: OR 0=0",
    pattern: /\bOR\s{1,10}0\s*=\s*0\b/i
  },
  {
    id: "sql-sleep-benchmark",
    description: "Time-based blind injection: SLEEP() or BENCHMARK()",
    pattern: /\b(?:SLEEP|BENCHMARK)\s*\(/i
  },
  {
    id: "sql-waitfor-delay",
    description: "MSSQL time-based blind injection: WAITFOR DELAY",
    pattern: /\bWAITFOR\s{1,20}DELAY\b/i
  },
  {
    id: "sql-char-function",
    description: "CHAR() function \u2014 used to obfuscate injected strings",
    pattern: /\bCHAR\s*\(\s*\d{1,3}/i
  },
  {
    id: "sql-information-schema",
    description: "INFORMATION_SCHEMA \u2014 reconnaissance query for table/column enumeration",
    pattern: /\bINFORMATION_SCHEMA\b/i
  }
];
var sql_default = SQL_PATTERNS;

// node_modules/is-unsafe/src/contexts/shell.js
var SHELL_PATTERNS = [
  {
    id: "shell-path-traversal-unix",
    description: "Unix path traversal: ../  \u2014 climbing the directory tree",
    pattern: /\.\.\//
  },
  {
    id: "shell-path-traversal-windows",
    description: "Windows path traversal: ..\\ \u2014 climbing the directory tree",
    pattern: /\.\.\\/
  },
  {
    id: "shell-path-traversal-encoded",
    description: "URL-encoded path traversal: %2e%2e or %2f variants",
    pattern: /%2e%2e|%2f\.\.|\.\.%2f/i
  },
  {
    id: "shell-null-byte",
    description: "Null byte injection: \\x00 or %00 \u2014 truncates strings in C-backed functions",
    pattern: /\x00|%00/
  },
  {
    id: "shell-semicolon",
    description: "Semicolon command separator: cmd1; cmd2",
    pattern: /;/
  },
  {
    id: "shell-pipe",
    description: "Pipe operator: cmd1 | cmd2",
    pattern: /\|/
  },
  {
    id: "shell-and-operator",
    description: "AND operator: cmd1 && cmd2",
    pattern: /&&/
  },
  {
    id: "shell-or-operator",
    description: "OR operator: cmd1 || cmd2",
    pattern: /\|\|/
  },
  {
    id: "shell-backtick",
    description: "Backtick command substitution: `cmd`",
    pattern: /`/
  },
  {
    id: "shell-dollar-paren",
    description: "Dollar-paren command substitution: $(cmd)",
    pattern: /\$\(/
  },
  {
    id: "shell-dollar-brace",
    description: "Dollar-brace variable expansion: ${var} \u2014 can be abused for injection",
    pattern: /\$\{/
  },
  {
    id: "shell-redirect-out",
    description: "Output redirection: cmd > file or cmd >> file",
    pattern: />{1,2}/
  },
  {
    id: "shell-redirect-in",
    description: "Input redirection: cmd < file",
    pattern: /</
  },
  {
    id: "shell-newline-injection",
    description: "Newline injection: \\n or \\r \u2014 can inject new shell commands",
    pattern: /[\n\r]/
  },
  {
    id: "shell-glob-star",
    description: "Glob expansion: * or ? \u2014 can expand to unintended files",
    // Only flag when combined with path separators to reduce false positives
    pattern: /[/\\][*?]/
  },
  {
    id: "shell-absolute-root",
    description: "Absolute root path injection: string starting with / or \\ (Windows UNC)",
    pattern: /^(?:\/|\\\\)/
  },
  {
    id: "shell-windows-drive",
    description: "Windows drive letter path injection: C:\\ or D:/",
    pattern: /^[a-zA-Z]:[/\\]/
  },
  {
    id: "shell-curl-wget",
    description: "curl/wget with URL or flags \u2014 can exfiltrate data or download payloads",
    // Require a URL scheme (http/https/ftp) or a flag (-) to reduce false positives
    // "curl is a tool" won't match; "curl http://..." or "curl -s ..." will
    pattern: /\b(?:curl|wget)\s+(?:https?:\/\/|ftp:\/\/|-)/i
  }
];
var shell_default = SHELL_PATTERNS;

// node_modules/is-unsafe/src/contexts/redos.js
var REDOS_PATTERNS = [
  {
    id: "redos-nested-quantifier-plus",
    description: "Nested + quantifier inside a group with outer quantifier: (a+)+, (.+b)*, etc.",
    // Matches any group containing a + quantifier, with an outer * or + — catches (a+)+, (.+b)*, etc.
    pattern: /\([^)]*\+[^)]*\)[+*]/
  },
  {
    id: "redos-nested-quantifier-star",
    description: "Nested * quantifier: (a*)* or (a*)+ \u2014 catastrophic backtracking",
    pattern: /\([^)]*\*[^)]*\)[*+]/
  },
  {
    id: "redos-nested-groups",
    description: "Doubly nested quantified groups: ((a+)+) \u2014 guaranteed catastrophic",
    pattern: /\(\([^)]{0,40}\)[+*]\)[+*]/
  },
  {
    id: "redos-alternation-overlap",
    description: "Overlapping alternation under quantifier: (a|a)+ \u2014 ambiguous NFA paths",
    // Detect repeated identical alternatives under a quantifier
    pattern: /\(([^|()]{1,20})\|(?:\1)(?:\|[^|()]{1,20}){0,5}\)[+*?]{1,2}/
  },
  {
    id: "redos-star-plus-concat",
    description: "(x*x)+ pattern \u2014 triggers super-linear backtracking",
    pattern: /\([^)]{0,10}\*[^)]{0,10}\)[+*]/
  },
  {
    id: "redos-dot-star-greedy",
    description: "(.*){n,} or (.+){n,} \u2014 repeated greedy dot quantifiers",
    pattern: /\(\.[*+]\)\{?\d/
  },
  {
    id: "redos-large-repetition",
    description: "Very large fixed or range repetition count {1000,} or {1000,n} \u2014 denial of service via backtracking",
    // Matches { followed by 4+ digits (≥1000), then optional ,digits }
    pattern: /\{\d{4,}(?:,\d*)?\}/
  },
  {
    id: "redos-catastrophic-alternation",
    description: "Long alternation with many similar branches \u2014 polynomial backtracking risk",
    // Heuristic: 10+ pipe-separated alternatives in a single group
    pattern: /\([^)]{0,200}(?:\|[^|)]{0,50}){9,}\)/
  }
];
var redos_default = REDOS_PATTERNS;

// node_modules/is-unsafe/src/contexts/nosql.js
var sep = `["'\\s]*:`;
var NOSQL_PATTERNS = [
  // ─── MongoDB $ operator injection ────────────────────────────────────────
  {
    id: "nosql-where-operator",
    description: "$where \u2014 executes arbitrary JavaScript server-side in MongoDB",
    pattern: new RegExp(`\\$where${sep}`, "i")
  },
  {
    id: "nosql-ne-operator",
    description: '$ne \u2014 "not equal" operator used to bypass equality checks',
    pattern: new RegExp(`\\$ne${sep}`, "i")
  },
  {
    id: "nosql-gt-operator",
    description: '$gt \u2014 "greater than" used to bypass password/value checks',
    pattern: new RegExp(`\\$gte?${sep}`, "i")
  },
  {
    id: "nosql-lt-operator",
    description: '$lt / $lte \u2014 "less than" bypass variants',
    pattern: new RegExp(`\\$lte?${sep}`, "i")
  },
  {
    id: "nosql-regex-operator",
    description: "$regex \u2014 can be used to extract data character by character (blind injection)",
    pattern: new RegExp(`\\$regex${sep}`, "i")
  },
  {
    id: "nosql-or-operator",
    description: "$or \u2014 logical OR; used to create always-true conditions",
    pattern: new RegExp(`\\$or${sep}\\s*\\[`, "i")
  },
  {
    id: "nosql-and-operator",
    description: "$and \u2014 logical AND operator injection",
    pattern: new RegExp(`\\$and${sep}\\s*\\[`, "i")
  },
  {
    id: "nosql-nor-operator",
    description: "$nor \u2014 logical NOR operator injection",
    pattern: new RegExp(`\\$nor${sep}\\s*\\[`, "i")
  },
  {
    id: "nosql-exists-operator",
    description: "$exists \u2014 can enumerate fields to determine schema",
    pattern: new RegExp(`\\$exists${sep}`, "i")
  },
  {
    id: "nosql-in-operator",
    description: "$in \u2014 matches any value in a list; can enumerate values",
    pattern: new RegExp(`\\$in${sep}\\s*\\[`, "i")
  },
  {
    id: "nosql-expr-operator",
    description: "$expr \u2014 allows aggregation expressions in queries (MongoDB 3.6+)",
    pattern: new RegExp(`\\$expr${sep}`, "i")
  },
  {
    id: "nosql-function-operator",
    description: "$function \u2014 executes arbitrary JavaScript in MongoDB 4.4+",
    pattern: new RegExp(`\\$function${sep}`, "i")
  },
  {
    id: "nosql-accumulator-operator",
    description: "$accumulator \u2014 custom aggregation with arbitrary JS execution",
    pattern: new RegExp(`\\$accumulator${sep}`, "i")
  },
  // ─── Prototype pollution ─────────────────────────────────────────────────
  {
    id: "nosql-proto-pollution",
    description: "__proto__ \u2014 prototype pollution via object key injection",
    pattern: /__proto__/
  },
  {
    id: "nosql-constructor-prototype",
    description: "constructor.prototype \u2014 alternative prototype pollution vector (dot notation or JSON key)",
    // Matches dot-notation (obj.constructor.prototype) and JSON key adjacency
    // ("constructor": {"prototype": ...})
    pattern: /constructor[\s"':.,{\[]*prototype/i
  },
  {
    id: "nosql-proto-bracket",
    description: '["__proto__"] \u2014 bracket-notation prototype pollution',
    pattern: /\[["']__proto__["']\]/
  }
];
var nosql_default = NOSQL_PATTERNS;

// node_modules/is-unsafe/src/contexts/log.js
var LOG_PATTERNS = [
  // ─── CRLF / newline injection ─────────────────────────────────────────────
  {
    id: "log-crlf-injection",
    description: "CRLF injection: literal \\r or \\n embeds fake log lines",
    pattern: /[\r\n]/
  },
  {
    id: "log-url-encoded-crlf",
    description: "URL-encoded CRLF: %0d, %0a, %0D, %0A \u2014 decoded by some log parsers",
    pattern: /%0[dDaA]/
  },
  {
    id: "log-unicode-newline",
    description: "Unicode newline variants: U+2028 (line separator), U+2029 (paragraph separator)",
    pattern: /[\u2028\u2029]/
  },
  // ─── Log4Shell / JNDI injection (CVE-2021-44228) ─────────────────────────
  {
    id: "log-log4shell-jndi",
    description: "Log4Shell: ${jndi:...} triggers remote code execution in Apache Log4j",
    pattern: /\$\{jndi\s*:/i
  },
  {
    id: "log-log4shell-obfuscated",
    description: "Obfuscated Log4Shell: ${::-j}... lookup-bypass prefix used to evade WAF detection",
    // ${::- is the Log4j lookup-bypass escape sequence; presence alone is suspicious
    pattern: /\$\{::-/
  },
  {
    id: "log-log4j-lookup",
    description: "Log4j lookup syntax: ${env:...}, ${sys:...}, ${ctx:...} \u2014 data exfiltration",
    pattern: /\$\{(?:env|sys|ctx|main|map|sd|web|docker|k8s|spring)\s*:/i
  },
  // ─── Server-Side Template Injection (SSTI) in log messages ───────────────
  {
    id: "log-ssti-double-brace",
    description: "SSTI double-brace: {{expression}} \u2014 Jinja2, Twig, Handlebars, etc.",
    pattern: /\{\{[\s\S]{0,80}\}\}/
  },
  {
    id: "log-ssti-hash-brace",
    description: "SSTI hash-brace: #{expression} \u2014 Thymeleaf, Velocity, Ruby ERB",
    pattern: /#\{[\s\S]{0,80}\}/
  },
  {
    id: "log-ssti-dollar-brace",
    description: "SSTI/EL injection: ${expression with operators or method calls} \u2014 JSP EL, Freemarker, SpEL",
    // Require that the ${...} content looks like an expression, not a plain variable name.
    // Flags if the content contains: . ( * + operators, or known SSTI keywords.
    // This avoids flagging ${PATH}, ${HOME} etc. (plain shell variables).
    pattern: /\$\{[^}]*(?:\.|\(|\*|\+|\bclass\b|\bruntime\b|\bprocess\b|\bexec\b)[^}]{0,80}\}/i
  },
  {
    id: "log-ssti-percent-tag",
    description: "SSTI ERB/ASP tag: <%= expression %> \u2014 Ruby ERB, ASP",
    pattern: /<%=[\s\S]{0,80}%>/
  },
  // ─── Null byte ────────────────────────────────────────────────────────────
  {
    id: "log-null-byte",
    description: "Null byte: \\x00 or %00 \u2014 can truncate log entries in C-backed loggers",
    pattern: /\x00|%00/
  },
  // ─── ANSI escape injection ────────────────────────────────────────────────
  {
    id: "log-ansi-escape",
    description: "ANSI escape sequence: ESC[ \u2014 can manipulate terminal output when logs are tailed",
    pattern: /\x1b\[/
  }
];
var log_default = LOG_PATTERNS;

// node_modules/is-unsafe/src/contexts/sql-strict.js
var SQL_STRICT_EXTRA = [
  {
    id: "sql-line-comment",
    description: "SQL line comment: -- followed by whitespace or end of string",
    pattern: /--(?:\s|$)/
  },
  {
    id: "sql-stacked-query",
    description: "Stacked queries: semicolon immediately followed by a SQL keyword",
    pattern: /;\s{0,10}(?:SELECT|INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|EXEC)\b/i
  },
  {
    id: "sql-hex-encoding",
    description: "Hex-encoded string injection: 0x41414141 style (MySQL)",
    pattern: /\b0x[0-9a-f]{4,}/i
  }
];
var SQL_STRICT_PATTERNS = [...sql_default, ...SQL_STRICT_EXTRA];
var sql_strict_default = SQL_STRICT_PATTERNS;

// node_modules/is-unsafe/src/util/decode-entities.js
var NAMED = Object.freeze({
  colon: ":",
  Tab: "	",
  NewLine: "\n"
});
var ENTITY_RE = /&(?:#[xX]0*([0-9a-fA-F]{1,6});?|#0*([0-9]{1,7});?|([a-zA-Z][a-zA-Z0-9]{1,15});)/g;
function decodeEntities(input) {
  if (input.indexOf("&") === -1) return input;
  return input.replace(ENTITY_RE, (match, hex, dec, name) => {
    if (name !== void 0) {
      return Object.prototype.hasOwnProperty.call(NAMED, name) ? NAMED[name] : match;
    }
    const cp = hex !== void 0 ? parseInt(hex, 16) : parseInt(dec, 10);
    if (!Number.isFinite(cp) || cp > 1114111) return match;
    return String.fromCodePoint(cp);
  });
}

// node_modules/is-unsafe/src/index.js
html_default.label = "HTML";
xml_default.label = "XML";
svg_default.label = "SVG";
html_default.decodeEntities = true;
xml_default.decodeEntities = true;
svg_default.decodeEntities = true;
sql_default.label = "SQL";
sql_strict_default.label = "SQL-STRICT";
shell_default.label = "SHELL";
redos_default.label = "REDOS";
nosql_default.label = "NOSQL";
log_default.label = "LOG";
var VALID_CONTEXTS = Object.freeze({
  HTML: html_default,
  XML: xml_default,
  SVG: svg_default,
  SQL: sql_default,
  "SQL-STRICT": sql_strict_default,
  SHELL: shell_default,
  REDOS: redos_default,
  NOSQL: nosql_default,
  LOG: log_default
});
function assertString(value) {
  if (typeof value !== "string") {
    throw new TypeError(
      `is-unsafe: first argument must be a string, got ${typeof value}`
    );
  }
}
function assertContext(context) {
  if (context instanceof RegExp) return;
  if (Array.isArray(context)) {
    if (context.length === 0) {
      throw new TypeError("is-unsafe: context must not be an empty array");
    }
    if (Array.isArray(context[0])) {
      for (const list of context) {
        if (!Array.isArray(list) || list.length === 0) {
          throw new TypeError(
            "is-unsafe: each context in the array must be a non-empty pattern array (PatternList)"
          );
        }
      }
    }
    return;
  }
  throw new TypeError(
    `is-unsafe: second argument must be a PatternList (e.g. HTML), an array of PatternLists (e.g. [HTML, XML]), or a RegExp. Got: ${typeof context}`
  );
}
function normalise(context) {
  if (context instanceof RegExp) return { lists: null, regex: context };
  if (Array.isArray(context[0])) return { lists: context, regex: null };
  return { lists: [context], regex: null };
}
function decodedCopy(value, list) {
  if (!list.decodeEntities) return null;
  const decoded = decodeEntities(value);
  return decoded === value ? null : decoded;
}
function matchList(value, list) {
  const label = list.label ?? "CUSTOM";
  const decoded = decodedCopy(value, list);
  for (const rule of list) {
    if (rule.pattern.test(value) || decoded !== null && rule.pattern.test(decoded)) {
      return { context: label, id: rule.id, description: rule.description, pattern: rule.pattern };
    }
  }
  return null;
}
function isUnsafe(value, context) {
  assertString(value);
  assertContext(context);
  const { lists, regex } = normalise(context);
  if (regex) return regex.test(value);
  for (const list of lists) {
    if (matchList(value, list) !== null) return true;
  }
  return false;
}

// node_modules/fast-xml-parser/src/xmlparser/OrderedObjParser.js
function extractRawAttributes(prefixedAttrs, options) {
  if (!prefixedAttrs) return {};
  const attrs = options.attributesGroupName ? prefixedAttrs[options.attributesGroupName] : prefixedAttrs;
  if (!attrs) return {};
  const rawAttrs = {};
  for (const key in attrs) {
    if (key.startsWith(options.attributeNamePrefix)) {
      const rawName = key.substring(options.attributeNamePrefix.length);
      rawAttrs[rawName] = attrs[key];
    } else {
      rawAttrs[key] = attrs[key];
    }
  }
  return rawAttrs;
}
function extractNamespace(rawTagName) {
  if (!rawTagName || typeof rawTagName !== "string") return void 0;
  const colonIndex = rawTagName.indexOf(":");
  if (colonIndex !== -1 && colonIndex > 0) {
    const ns = rawTagName.substring(0, colonIndex);
    if (ns !== "xmlns") {
      return ns;
    }
  }
  return void 0;
}
var OrderedObjParser = class {
  constructor(options, externalEntities) {
    this.options = options;
    this.currentNode = null;
    this.tagsNodeStack = [];
    this.parseXml = parseXml;
    this.parseTextData = parseTextData;
    this.resolveNameSpace = resolveNameSpace;
    this.buildAttributesMap = buildAttributesMap;
    this.isItStopNode = isItStopNode;
    this.replaceEntitiesValue = replaceEntitiesValue;
    this.readStopNodeData = readStopNodeData;
    this.saveTextToParentTag = saveTextToParentTag;
    this.addChild = addChild;
    this.ignoreAttributesFn = getIgnoreAttributesFn(this.options.ignoreAttributes);
    this.entityExpansionCount = 0;
    this.currentExpandedLength = 0;
    this.doctypefound = false;
    let namedEntities = { ...XML };
    if (this.options.entityDecoder) {
      this.entityDecoder = this.options.entityDecoder;
    } else {
      if (typeof this.options.htmlEntities === "object") namedEntities = this.options.htmlEntities;
      else if (this.options.htmlEntities === true) namedEntities = { ...COMMON_HTML, ...CURRENCY };
      this.entityDecoder = new EntityDecoder({
        namedEntities: { ...namedEntities, ...externalEntities },
        numericAllowed: this.options.htmlEntities,
        limit: {
          maxTotalExpansions: this.options.processEntities.maxTotalExpansions,
          maxExpandedLength: this.options.processEntities.maxExpandedLength,
          applyLimitsTo: this.options.processEntities.appliesTo
        },
        // onExternalEntity: (name, value) => isUnsafe(value) ? 'block' : 'allow',
        onInputEntity: (name, value) => (
          //TODO: VALID_CONTEXTS.HTML should be set only if this.options.htmlEntities
          isUnsafe(value, [html_default, xml_default]) ? ENTITY_ACTION.BLOCK : ENTITY_ACTION.ALLOW
        )
        //postCheck: resolved => resolved
      });
    }
    this.matcher = new Matcher();
    this.readonlyMatcher = this.matcher.readOnly();
    this.isCurrentNodeStopNode = false;
    this.stopNodeExpressionsSet = new ExpressionSet();
    const stopNodesOpts = this.options.stopNodes;
    if (stopNodesOpts && stopNodesOpts.length > 0) {
      for (let i = 0; i < stopNodesOpts.length; i++) {
        const stopNodeExp = stopNodesOpts[i];
        if (typeof stopNodeExp === "string") {
          this.stopNodeExpressionsSet.add(new Expression(stopNodeExp));
        } else if (stopNodeExp instanceof Expression) {
          this.stopNodeExpressionsSet.add(stopNodeExp);
        }
      }
      this.stopNodeExpressionsSet.seal();
    }
  }
};
function parseTextData(val, tagName, jPath, dontTrim, hasAttributes, isLeafNode, escapeEntities) {
  const options = this.options;
  if (val !== void 0) {
    if (options.trimValues && !dontTrim) {
      val = val.trim();
    }
    if (val.length > 0) {
      if (!escapeEntities) val = this.replaceEntitiesValue(val, tagName, jPath);
      const jPathOrMatcher = options.jPath ? jPath.toString() : jPath;
      const newval = options.tagValueProcessor(tagName, val, jPathOrMatcher, hasAttributes, isLeafNode);
      if (newval === null || newval === void 0) {
        return val;
      } else if (typeof newval !== typeof val || newval !== val) {
        return newval;
      } else if (options.trimValues) {
        return parseValue(val, options.parseTagValue, options.numberParseOptions);
      } else {
        const trimmedVal = val.trim();
        if (trimmedVal === val) {
          return parseValue(val, options.parseTagValue, options.numberParseOptions);
        } else {
          return val;
        }
      }
    }
  }
}
function resolveNameSpace(tagname) {
  if (this.options.removeNSPrefix) {
    const tags = tagname.split(":");
    const prefix = tagname.charAt(0) === "/" ? "/" : "";
    if (tags[0] === "xmlns") {
      return "";
    }
    if (tags.length === 2) {
      tagname = prefix + tags[1];
    }
  }
  return tagname;
}
var attrsRegx = /([^\s=]+)\s*(=\s*(?:"([^"]*)"|'([^']*)'))?/gm;
function attrValue(match) {
  return match[3] !== void 0 ? match[3] : match[4];
}
function buildAttributesMap(attrStr, jPath, tagName, force = false) {
  const options = this.options;
  if (force === true || options.ignoreAttributes !== true && typeof attrStr === "string") {
    const matches = getAllMatches(attrStr, attrsRegx);
    const len = matches.length;
    const attrs = {};
    const processedVals = new Array(len);
    let hasRawAttrs = false;
    const rawAttrsForMatcher = {};
    for (let i = 0; i < len; i++) {
      const attrName = this.resolveNameSpace(matches[i][1]);
      const oldVal = attrValue(matches[i]);
      if (attrName.length && oldVal !== void 0) {
        let val = oldVal;
        if (options.trimValues) val = val.trim();
        val = this.replaceEntitiesValue(val, tagName, this.readonlyMatcher);
        processedVals[i] = val;
        rawAttrsForMatcher[attrName] = val;
        hasRawAttrs = true;
      }
    }
    if (hasRawAttrs && typeof jPath === "object" && jPath.updateCurrent) {
      jPath.updateCurrent(rawAttrsForMatcher);
    }
    const jPathStr = options.jPath ? jPath.toString() : this.readonlyMatcher;
    let hasAttrs = false;
    for (let i = 0; i < len; i++) {
      const attrName = this.resolveNameSpace(matches[i][1]);
      if (this.ignoreAttributesFn(attrName, jPathStr)) continue;
      let aName = options.attributeNamePrefix + attrName;
      if (attrName.length) {
        if (options.transformAttributeName) {
          aName = options.transformAttributeName(aName);
        }
        aName = sanitizeName(aName, options);
        if (attrValue(matches[i]) !== void 0) {
          const oldVal = processedVals[i];
          const newVal = options.attributeValueProcessor(attrName, oldVal, jPathStr);
          if (newVal === null || newVal === void 0) {
            attrs[aName] = oldVal;
          } else if (typeof newVal !== typeof oldVal || newVal !== oldVal) {
            attrs[aName] = newVal;
          } else {
            attrs[aName] = parseValue(oldVal, options.parseAttributeValue, options.numberParseOptions);
          }
          hasAttrs = true;
        } else if (options.allowBooleanAttributes) {
          attrs[aName] = true;
          hasAttrs = true;
        }
      }
    }
    if (!hasAttrs) return;
    if (options.attributesGroupName && !options.preserveOrder) {
      const attrCollection = {};
      attrCollection[options.attributesGroupName] = attrs;
      return attrCollection;
    }
    return attrs;
  }
}
var parseXml = function(xmlData) {
  const options = this.options;
  const crlfPositions = options.captureMetaData ? [] : void 0;
  xmlData = xmlData.replace(/\r\n?/g, options.captureMetaData ? (newline, index) => {
    if (newline.length === 2) {
      crlfPositions.push(index - crlfPositions.length);
    }
    return "\n";
  } : "\n");
  const xmlObj = new XmlNode("!xml");
  let currentNode = xmlObj;
  let textData = "";
  this.matcher.reset();
  this.entityDecoder.reset();
  this.entityExpansionCount = 0;
  this.currentExpandedLength = 0;
  this.doctypefound = false;
  const docTypeReader = new DocTypeReader(options.processEntities);
  const xmlLen = xmlData.length;
  for (let i = 0; i < xmlLen; i++) {
    const ch = xmlData[i];
    if (ch === "<") {
      const c1 = xmlData.charCodeAt(i + 1);
      if (c1 === 47) {
        const closeIndex = findClosingIndex(xmlData, ">", i, "Closing Tag is not closed.");
        let tagName = xmlData.substring(i + 2, closeIndex).trim();
        if (options.removeNSPrefix) {
          const colonIndex = tagName.indexOf(":");
          if (colonIndex !== -1) {
            tagName = tagName.substr(colonIndex + 1);
          }
        }
        tagName = transformTagName(options.transformTagName, tagName, "", options).tagName;
        if (currentNode) {
          textData = this.saveTextToParentTag(textData, currentNode, this.readonlyMatcher);
        }
        const lastTagName = this.matcher.getCurrentTag();
        if (tagName && options.unpairedTagsSet.has(tagName)) {
          throw new Error(`Unpaired tag can not be used as closing tag: </${tagName}>`);
        }
        if (lastTagName && options.unpairedTagsSet.has(lastTagName)) {
          this.matcher.pop();
          this.tagsNodeStack.pop();
        }
        this.matcher.pop();
        this.isCurrentNodeStopNode = false;
        currentNode = this.tagsNodeStack.pop() || xmlObj;
        if (options.captureMetaData && currentNode) {
          currentNode.addEndIndex(getOriginalIndex(closeIndex + 1, crlfPositions));
        }
        textData = "";
        i = closeIndex;
      } else if (c1 === 63) {
        let tagData = readTagExp(xmlData, i, false, "?>");
        if (!tagData) throw new Error("Pi Tag is not closed.");
        textData = this.saveTextToParentTag(textData, currentNode, this.readonlyMatcher);
        const attsMap = this.buildAttributesMap(tagData.tagExp, this.matcher, tagData.tagName, true);
        if (attsMap) {
          const ver = attsMap[this.options.attributeNamePrefix + "version"];
          this.entityDecoder.setXmlVersion(Number(ver) || 1);
          docTypeReader.setXmlVersion(Number(ver) || 1);
        }
        if (options.ignoreDeclaration && tagData.tagName === "?xml" || options.ignorePiTags) {
        } else {
          const childNode = new XmlNode(tagData.tagName);
          childNode.add(options.textNodeName, "");
          if (tagData.tagName !== tagData.tagExp && tagData.attrExpPresent && options.ignoreAttributes !== true) {
            childNode[":@"] = attsMap;
          }
          const startIndex = options.captureMetaData ? getOriginalIndex(i, crlfPositions) : i;
          this.addChild(currentNode, childNode, this.readonlyMatcher, startIndex);
          if (options.captureMetaData) {
            currentNode.addEndIndex(getOriginalIndex(tagData.closeIndex + 2, crlfPositions));
          }
        }
        i = tagData.closeIndex + 1;
      } else if (c1 === 33 && xmlData.charCodeAt(i + 2) === 45 && xmlData.charCodeAt(i + 3) === 45) {
        const endIndex = findClosingIndex(xmlData, "-->", i + 4, "Comment is not closed.");
        if (options.commentPropName) {
          const comment = xmlData.substring(i + 4, endIndex - 2);
          textData = this.saveTextToParentTag(textData, currentNode, this.readonlyMatcher);
          currentNode.add(options.commentPropName, [{ [options.textNodeName]: comment }]);
        }
        i = endIndex;
      } else if (c1 === 33 && xmlData.charCodeAt(i + 2) === 68) {
        if (this.doctypefound) throw new Error("Multiple DOCTYPE declarations found.");
        this.doctypefound = true;
        const result = docTypeReader.readDocType(xmlData, i);
        this.entityDecoder.addInputEntities(result.entities);
        i = result.i;
      } else if (c1 === 33 && xmlData.charCodeAt(i + 2) === 91) {
        const closeIndex = findClosingIndex(xmlData, "]]>", i, "CDATA is not closed.") - 2;
        const tagExp = xmlData.substring(i + 9, closeIndex);
        textData = this.saveTextToParentTag(textData, currentNode, this.readonlyMatcher);
        let val = this.parseTextData(tagExp, currentNode.tagname, this.readonlyMatcher, true, false, true, true);
        if (val == void 0) val = "";
        if (options.cdataPropName) {
          currentNode.add(options.cdataPropName, [{ [options.textNodeName]: tagExp }]);
        } else {
          currentNode.add(options.textNodeName, val);
        }
        i = closeIndex + 2;
      } else {
        let result = readTagExp(xmlData, i, options.removeNSPrefix);
        if (!result) {
          const context = xmlData.substring(Math.max(0, i - 50), Math.min(xmlLen, i + 50));
          throw new Error(`readTagExp returned undefined at position ${i}. Context: "${context}"`);
        }
        let tagName = result.tagName;
        const rawTagName = result.rawTagName;
        let tagExp = result.tagExp;
        let attrExpPresent = result.attrExpPresent;
        let closeIndex = result.closeIndex;
        ({ tagName, tagExp } = transformTagName(options.transformTagName, tagName, tagExp, options));
        if (options.strictReservedNames && (tagName === options.commentPropName || tagName === options.cdataPropName || tagName === options.textNodeName || tagName === options.attributesGroupName)) {
          throw new Error(`Invalid tag name: ${tagName}`);
        }
        if (currentNode && textData) {
          if (currentNode.tagname !== "!xml") {
            textData = this.saveTextToParentTag(textData, currentNode, this.readonlyMatcher, false);
          }
        }
        const lastTag = currentNode;
        if (lastTag && options.unpairedTagsSet.has(lastTag.tagname)) {
          currentNode = this.tagsNodeStack.pop();
          this.matcher.pop();
        }
        let isSelfClosing = false;
        if (tagExp.length > 0 && tagExp.lastIndexOf("/") === tagExp.length - 1) {
          isSelfClosing = true;
          if (tagName[tagName.length - 1] === "/") {
            tagName = tagName.substr(0, tagName.length - 1);
            tagExp = tagName;
          } else {
            tagExp = tagExp.substr(0, tagExp.length - 1);
          }
          attrExpPresent = tagName !== tagExp;
        }
        let prefixedAttrs = null;
        let rawAttrs = {};
        let namespace = void 0;
        namespace = extractNamespace(rawTagName);
        if (tagName !== xmlObj.tagname) {
          this.matcher.push(tagName, {}, namespace);
        }
        if (tagName !== tagExp && attrExpPresent) {
          prefixedAttrs = this.buildAttributesMap(tagExp, this.matcher, tagName);
          if (prefixedAttrs) {
            rawAttrs = extractRawAttributes(prefixedAttrs, options);
          }
        }
        if (tagName !== xmlObj.tagname) {
          this.isCurrentNodeStopNode = this.isItStopNode();
        }
        const startIndex = options.captureMetaData ? getOriginalIndex(i, crlfPositions) : i;
        if (this.isCurrentNodeStopNode) {
          let tagContent = "";
          if (isSelfClosing) {
            i = result.closeIndex;
          } else if (options.unpairedTagsSet.has(tagName)) {
            i = result.closeIndex;
          } else {
            const result2 = this.readStopNodeData(xmlData, rawTagName, closeIndex + 1);
            if (!result2) throw new Error(`Unexpected end of ${rawTagName}`);
            i = result2.i;
            tagContent = result2.tagContent;
          }
          const childNode = new XmlNode(tagName);
          if (prefixedAttrs) {
            childNode[":@"] = prefixedAttrs;
          }
          childNode.add(options.textNodeName, tagContent);
          this.matcher.pop();
          this.isCurrentNodeStopNode = false;
          this.addChild(currentNode, childNode, this.readonlyMatcher, startIndex);
          if (options.captureMetaData) {
            currentNode.addEndIndex(getOriginalIndex(i + 1, crlfPositions));
          }
        } else {
          if (isSelfClosing) {
            ({ tagName, tagExp } = transformTagName(options.transformTagName, tagName, tagExp, options));
            const childNode = new XmlNode(tagName);
            if (prefixedAttrs) {
              childNode[":@"] = prefixedAttrs;
            }
            this.addChild(currentNode, childNode, this.readonlyMatcher, startIndex);
            if (options.captureMetaData) {
              currentNode.addEndIndex(getOriginalIndex(closeIndex + 1, crlfPositions));
            }
            this.matcher.pop();
            this.isCurrentNodeStopNode = false;
          } else if (options.unpairedTagsSet.has(tagName)) {
            const childNode = new XmlNode(tagName);
            if (prefixedAttrs) {
              childNode[":@"] = prefixedAttrs;
            }
            this.addChild(currentNode, childNode, this.readonlyMatcher, startIndex);
            if (options.captureMetaData) {
              currentNode.addEndIndex(getOriginalIndex(result.closeIndex + 1, crlfPositions));
            }
            this.matcher.pop();
            this.isCurrentNodeStopNode = false;
            i = result.closeIndex;
            continue;
          } else {
            const childNode = new XmlNode(tagName);
            if (this.tagsNodeStack.length > options.maxNestedTags) {
              throw new Error("Maximum nested tags exceeded");
            }
            this.tagsNodeStack.push(currentNode);
            if (prefixedAttrs) {
              childNode[":@"] = prefixedAttrs;
            }
            this.addChild(currentNode, childNode, this.readonlyMatcher, startIndex);
            currentNode = childNode;
          }
          textData = "";
          i = closeIndex;
        }
      }
    } else {
      textData += xmlData[i];
    }
  }
  return xmlObj.child;
};
function getOriginalIndex(index, crlfPositions) {
  let low = 0;
  let high = crlfPositions.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (crlfPositions[middle] < index) low = middle + 1;
    else high = middle;
  }
  return index + low;
}
function addChild(currentNode, childNode, matcher, startIndex) {
  if (!this.options.captureMetaData) startIndex = void 0;
  const jPathOrMatcher = this.options.jPath ? matcher.toString() : matcher;
  const result = this.options.updateTag(childNode.tagname, jPathOrMatcher, childNode[":@"]);
  if (result === false) {
  } else if (typeof result === "string") {
    childNode.tagname = result;
    currentNode.addChild(childNode, startIndex);
  } else {
    currentNode.addChild(childNode, startIndex);
  }
}
function replaceEntitiesValue(val, tagName, jPath) {
  const entityConfig = this.options.processEntities;
  if (!entityConfig || !entityConfig.enabled) {
    return val;
  }
  if (entityConfig.allowedTags) {
    const jPathOrMatcher = this.options.jPath ? jPath.toString() : jPath;
    const allowed = Array.isArray(entityConfig.allowedTags) ? entityConfig.allowedTags.includes(tagName) : entityConfig.allowedTags(tagName, jPathOrMatcher);
    if (!allowed) {
      return val;
    }
  }
  if (entityConfig.tagFilter) {
    const jPathOrMatcher = this.options.jPath ? jPath.toString() : jPath;
    if (!entityConfig.tagFilter(tagName, jPathOrMatcher)) {
      return val;
    }
  }
  return this.entityDecoder.decode(val);
}
function saveTextToParentTag(textData, parentNode, matcher, isLeafNode) {
  if (textData) {
    if (isLeafNode === void 0) isLeafNode = parentNode.child.length === 0;
    textData = this.parseTextData(
      textData,
      parentNode.tagname,
      matcher,
      false,
      parentNode[":@"] ? Object.keys(parentNode[":@"]).length !== 0 : false,
      isLeafNode
    );
    if (textData !== void 0 && textData !== "")
      parentNode.add(this.options.textNodeName, textData);
    textData = "";
  }
  return textData;
}
function isItStopNode() {
  if (this.stopNodeExpressionsSet.size === 0) return false;
  return this.matcher.matchesAny(this.stopNodeExpressionsSet);
}
function tagExpWithClosingIndex(xmlData, i, closingChar = ">") {
  const len = xmlData.length;
  const closeCode0 = closingChar.charCodeAt(0);
  const closeCode1 = closingChar.length > 1 ? closingChar.charCodeAt(1) : -1;
  let result = "";
  let segmentStart = i;
  for (let index = i; index < len; index++) {
    const code = xmlData.charCodeAt(index);
    if (code === 34 || code === 39) {
      index = xmlData.indexOf(xmlData[index], index + 1);
      if (index === -1) return;
    } else if (code === closeCode0) {
      if (closeCode1 !== -1) {
        if (xmlData.charCodeAt(index + 1) === closeCode1) {
          result += xmlData.substring(segmentStart, index);
          return { data: result, index };
        }
      } else {
        result += xmlData.substring(segmentStart, index);
        return { data: result, index };
      }
    } else if (code === 9) {
      result += xmlData.substring(segmentStart, index) + " ";
      segmentStart = index + 1;
    }
  }
}
function findClosingIndex(xmlData, str, i, errMsg) {
  const closingIndex = xmlData.indexOf(str, i);
  if (closingIndex === -1) {
    throw new Error(errMsg);
  } else {
    return closingIndex + str.length - 1;
  }
}
function findClosingChar(xmlData, char, i, errMsg) {
  const closingIndex = xmlData.indexOf(char, i);
  if (closingIndex === -1) throw new Error(errMsg);
  return closingIndex;
}
function readTagExp(xmlData, i, removeNSPrefix, closingChar = ">") {
  const result = tagExpWithClosingIndex(xmlData, i + 1, closingChar);
  if (!result) return;
  let tagExp = result.data;
  const closeIndex = result.index;
  const separatorIndex = tagExp.search(/\s/);
  let tagName = tagExp;
  let attrExpPresent = true;
  if (separatorIndex !== -1) {
    tagName = tagExp.substring(0, separatorIndex);
    tagExp = tagExp.substring(separatorIndex + 1).trimStart();
  }
  const rawTagName = tagName;
  if (removeNSPrefix) {
    const colonIndex = tagName.indexOf(":");
    if (colonIndex !== -1) {
      tagName = tagName.substr(colonIndex + 1);
      attrExpPresent = tagName !== result.data.substr(colonIndex + 1);
    }
  }
  return {
    tagName,
    tagExp,
    closeIndex,
    attrExpPresent,
    rawTagName
  };
}
function readStopNodeData(xmlData, tagName, i) {
  const startIndex = i;
  let openTagCount = 1;
  let lenient = false;
  let nextGt = -1;
  const xmllen = xmlData.length;
  for (; i < xmllen; i++) {
    if (xmlData[i] === "<") {
      const c1 = xmlData.charCodeAt(i + 1);
      if (c1 === 47) {
        const closeIndex = findClosingChar(xmlData, ">", i, `${tagName} is not closed`);
        let closeTagName = xmlData.substring(i + 2, closeIndex).trim();
        if (closeTagName === tagName) {
          openTagCount--;
          if (openTagCount === 0) {
            return {
              tagContent: xmlData.substring(startIndex, i),
              i: closeIndex
            };
          }
        }
        i = closeIndex;
      } else if (c1 === 63) {
        const closeIndex = findClosingIndex(xmlData, "?>", i + 1, "StopNode is not closed.");
        i = closeIndex;
      } else if (c1 === 33 && xmlData.charCodeAt(i + 2) === 45 && xmlData.charCodeAt(i + 3) === 45) {
        const closeIndex = findClosingIndex(xmlData, "-->", i + 3, "StopNode is not closed.");
        i = closeIndex;
      } else if (c1 === 33 && xmlData.charCodeAt(i + 2) === 91) {
        const closeIndex = findClosingIndex(xmlData, "]]>", i, "StopNode is not closed.") - 2;
        i = closeIndex;
      } else {
        const tagData = lenient ? void 0 : readTagExp(xmlData, i, false);
        if (tagData) {
          const openTagName = tagData.tagName;
          if (openTagName === tagName && tagData.tagExp[tagData.tagExp.length - 1] !== "/") {
            openTagCount++;
          }
          i = tagData.closeIndex;
        } else {
          lenient = true;
          if (nextGt < i) {
            nextGt = xmlData.indexOf(">", i);
            if (nextGt === -1) return;
          }
          const nextLt = xmlData.indexOf("<", i + 1);
          if (nextLt === -1 || nextLt > nextGt) {
            const exp = xmlData.substring(i + 1, nextGt);
            const sep2 = exp.search(/\s/);
            const name = sep2 === -1 ? exp : exp.substring(0, sep2);
            if (name === tagName && exp[exp.length - 1] !== "/") openTagCount++;
            i = nextGt;
          }
        }
      }
    }
  }
}
function parseValue(val, shouldParse, options) {
  if (shouldParse && typeof val === "string") {
    const newval = val.trim();
    if (newval === "true") return true;
    else if (newval === "false") return false;
    else return toNumber(val, options);
  } else {
    if (isExist(val)) {
      return val;
    } else {
      return "";
    }
  }
}
function transformTagName(fn, tagName, tagExp, options) {
  if (fn) {
    const newTagName = fn(tagName);
    if (tagExp === tagName) {
      tagExp = newTagName;
    }
    tagName = newTagName;
  }
  tagName = sanitizeName(tagName, options);
  return { tagName, tagExp };
}
function sanitizeName(name, options) {
  if (criticalProperties.includes(name)) {
    throw new Error(`[SECURITY] Invalid name: "${name}" is a reserved JavaScript keyword that could cause prototype pollution`);
  } else if (DANGEROUS_PROPERTY_NAMES.includes(name)) {
    return options.onDangerousProperty(name);
  }
  return name;
}

// node_modules/fast-xml-parser/src/xmlparser/node2json.js
var METADATA_SYMBOL2 = XmlNode.getMetaDataSymbol();
function stripAttributePrefix(attrs, prefix) {
  if (!attrs || typeof attrs !== "object") return {};
  if (!prefix) return attrs;
  const rawAttrs = {};
  for (const key in attrs) {
    if (key.startsWith(prefix)) {
      const rawName = key.substring(prefix.length);
      rawAttrs[rawName] = attrs[key];
    } else {
      rawAttrs[key] = attrs[key];
    }
  }
  return rawAttrs;
}
function prettify(node, options, matcher, readonlyMatcher) {
  return compress(node, options, matcher, readonlyMatcher);
}
function compress(arr, options, matcher, readonlyMatcher) {
  let text;
  const compressedObj = {};
  for (let i = 0; i < arr.length; i++) {
    const tagObj = arr[i];
    const property = propName(tagObj);
    if (property !== void 0 && property !== options.textNodeName) {
      const rawAttrs = stripAttributePrefix(
        tagObj[":@"] || {},
        options.attributeNamePrefix
      );
      matcher.push(property, rawAttrs);
    }
    if (property === options.textNodeName) {
      if (text === void 0) text = tagObj[property];
      else text += "" + tagObj[property];
    } else if (property === void 0) {
      continue;
    } else if (tagObj[property]) {
      let val = compress(tagObj[property], options, matcher, readonlyMatcher);
      const isLeaf = isLeafTag(val, options);
      if (Object.keys(val).length === 0 && options.alwaysCreateTextNode) {
        val[options.textNodeName] = "";
      }
      if (tagObj[":@"]) {
        assignAttributes(val, tagObj[":@"], readonlyMatcher, options);
      } else if (Object.keys(val).length === 1 && val[options.textNodeName] !== void 0 && !options.alwaysCreateTextNode) {
        val = val[options.textNodeName];
      } else if (Object.keys(val).length === 0) {
        if (options.alwaysCreateTextNode) val[options.textNodeName] = "";
        else val = "";
      }
      if (tagObj[METADATA_SYMBOL2] !== void 0 && typeof val === "object" && val !== null) {
        val[METADATA_SYMBOL2] = tagObj[METADATA_SYMBOL2];
      }
      if (compressedObj[property] !== void 0 && Object.prototype.hasOwnProperty.call(compressedObj, property)) {
        if (!Array.isArray(compressedObj[property])) {
          compressedObj[property] = [compressedObj[property]];
        }
        compressedObj[property].push(val);
      } else {
        const jPathOrMatcher = options.jPath ? readonlyMatcher.toString() : readonlyMatcher;
        if (options.isArray(property, jPathOrMatcher, isLeaf)) {
          compressedObj[property] = [val];
        } else {
          compressedObj[property] = val;
        }
      }
      if (property !== void 0 && property !== options.textNodeName) {
        matcher.pop();
      }
    }
  }
  if (typeof text === "string") {
    if (text.length > 0) compressedObj[options.textNodeName] = text;
  } else if (text !== void 0) compressedObj[options.textNodeName] = text;
  return compressedObj;
}
function propName(obj) {
  const keys = Object.keys(obj);
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    if (key !== ":@") return key;
  }
}
function assignAttributes(obj, attrMap, readonlyMatcher, options) {
  if (attrMap) {
    const keys = Object.keys(attrMap);
    const len = keys.length;
    for (let i = 0; i < len; i++) {
      const atrrName = keys[i];
      const rawAttrName = atrrName.startsWith(options.attributeNamePrefix) ? atrrName.substring(options.attributeNamePrefix.length) : atrrName;
      const jPathOrMatcher = options.jPath ? readonlyMatcher.toString() + "." + rawAttrName : readonlyMatcher;
      if (options.isArray(atrrName, jPathOrMatcher, true, true)) {
        obj[atrrName] = [attrMap[atrrName]];
      } else {
        obj[atrrName] = attrMap[atrrName];
      }
    }
  }
}
function isLeafTag(obj, options) {
  const { textNodeName } = options;
  const propCount = Object.keys(obj).length;
  if (propCount === 0) {
    return true;
  }
  if (propCount === 1 && (obj[textNodeName] || typeof obj[textNodeName] === "boolean" || obj[textNodeName] === 0)) {
    return true;
  }
  return false;
}

// node_modules/fast-xml-parser/src/xmlparser/XMLParser.js
var XMLParser = class {
  constructor(options) {
    this.externalEntities = {};
    this.options = buildOptions(options);
  }
  /**
   * Parse XML dats to JS object 
   * @param {string|Uint8Array} xmlData 
   * @param {boolean|Object} validationOption 
   */
  parse(xmlData, validationOption) {
    if (typeof xmlData !== "string" && xmlData.toString) {
      if (xmlData instanceof Uint8Array && !(typeof Buffer !== "undefined" && Buffer.isBuffer(xmlData))) {
        xmlData = new TextDecoder("utf-8", { ignoreBOM: true }).decode(xmlData);
      } else {
        xmlData = xmlData.toString();
      }
    } else if (typeof xmlData !== "string") {
      throw new Error("XML data is accepted in String or Bytes[] form.");
    }
    if (validationOption) {
      if (validationOption === true) validationOption = {};
      const result = validate(xmlData, validationOption);
      if (result !== true) {
        throw Error(`${result.err.msg}:${result.err.line}:${result.err.col}`);
      }
    }
    const orderedObjParser = new OrderedObjParser(this.options, this.externalEntities);
    const orderedResult = orderedObjParser.parseXml(xmlData);
    if (this.options.preserveOrder || orderedResult === void 0) return orderedResult;
    else return prettify(orderedResult, this.options, orderedObjParser.matcher, orderedObjParser.readonlyMatcher);
  }
  /**
   * Add Entity which is not by default supported by this library
   * @param {string} key 
   * @param {string} value 
   */
  addEntity(key, value) {
    if (value.indexOf("&") !== -1) {
      throw new Error("Entity value can't have '&'");
    } else if (key.indexOf("&") !== -1 || key.indexOf(";") !== -1) {
      throw new Error("An entity must be set without '&' and ';'. Eg. use '#xD' for '&#xD;'");
    } else if (value === "&") {
      throw new Error("An entity with value '&' is not permitted");
    } else {
      this.externalEntities[key] = value;
    }
  }
  /**
   * Returns a Symbol that can be used to access the metadata
   * property on a node.
   * 
   * If Symbol is not available in the environment, an ordinary property is used
   * and the name of the property is here returned.
   * 
   * The XMLMetaData property is only present when `captureMetaData`
   * is true in the options.
   */
  static getMetaDataSymbol() {
    return XmlNode.getMetaDataSymbol();
  }
};

// src/testReportParser.ts
var xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  allowBooleanAttributes: true,
  parseAttributeValue: false,
  trimValues: true
});
function toArray(val) {
  if (val === void 0 || val === null) {
    return [];
  }
  return Array.isArray(val) ? val : [val];
}
function splitReportPaths(raw) {
  const results = [];
  let current = "";
  let braceDepth = 0;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === "{") {
      braceDepth += 1;
      current += ch;
    } else if (ch === "}") {
      braceDepth = Math.max(0, braceDepth - 1);
      current += ch;
    } else if (ch === "\n" || ch === "\r" || ch === "," && braceDepth === 0) {
      const trimmed = current.trim();
      if (trimmed) {
        results.push(trimmed);
      }
      current = "";
    } else {
      current += ch;
    }
  }
  const tail = current.trim();
  if (tail) {
    results.push(tail);
  }
  return results;
}
var IGNORED_DIRS = /* @__PURE__ */ new Set(["node_modules", ".git", "dist"]);
function staticGlobPrefix(pattern) {
  const normalized = pattern.replace(/\\/g, "/").replace(/^\.\//, "");
  const firstMeta = normalized.search(/[*?{]/);
  const staticPart = firstMeta === -1 ? normalized : normalized.slice(0, firstMeta);
  const lastSlash = staticPart.lastIndexOf("/");
  return lastSlash === -1 ? "" : staticPart.slice(0, lastSlash + 1);
}
function walkFiles(dir, ignoreDirs = IGNORED_DIRS) {
  const results = [];
  if (!(0, import_node_fs2.existsSync)(dir) || !(0, import_node_fs2.statSync)(dir).isDirectory()) {
    return results;
  }
  for (const entry of (0, import_node_fs2.readdirSync)(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (ignoreDirs.has(entry.name)) {
        continue;
      }
      results.push(...walkFiles((0, import_node_path2.join)(dir, entry.name), ignoreDirs));
    } else if (entry.isFile()) {
      results.push((0, import_node_path2.join)(dir, entry.name));
    }
  }
  return results;
}
function resolveReportFiles(patterns, cwd = process.cwd()) {
  const resolved = /* @__PURE__ */ new Set();
  const walkCache = /* @__PURE__ */ new Map();
  for (const rawPattern of patterns) {
    const trimmed = rawPattern.trim();
    if (!trimmed) {
      continue;
    }
    for (const pattern of expandBraces(trimmed)) {
      const hasGlob = /[*?]/.test(pattern);
      if (!hasGlob) {
        const fullPath = (0, import_node_path2.resolve)(cwd, pattern);
        if ((0, import_node_fs2.existsSync)(fullPath) && (0, import_node_fs2.statSync)(fullPath).isFile()) {
          resolved.add(fullPath);
        }
        continue;
      }
      const prefix = staticGlobPrefix(pattern);
      const prefixSegments = prefix.split("/").filter(Boolean);
      if (prefixSegments.some((segment) => IGNORED_DIRS.has(segment))) {
        continue;
      }
      const walkRoot = prefix ? (0, import_node_path2.resolve)(cwd, prefix) : cwd;
      let files = walkCache.get(walkRoot);
      if (!files) {
        files = walkFiles(walkRoot);
        walkCache.set(walkRoot, files);
      }
      const regex = globToRegExp(pattern);
      for (const filePath of files) {
        const rel = (0, import_node_path2.relative)(cwd, filePath).replace(/\\/g, "/");
        if (regex.test(rel)) {
          resolved.add(filePath);
        }
      }
    }
  }
  return Array.from(resolved).sort();
}
function parseJunitXml(xmlContent) {
  const parsed = xmlParser.parse(xmlContent);
  const cases = [];
  function extractSuite(suiteNode, parentSuiteName = "") {
    const suiteName = String(suiteNode["@_name"] ?? parentSuiteName ?? "default-suite").trim() || "default-suite";
    const suiteFile = suiteNode["@_file"] ? String(suiteNode["@_file"]) : void 0;
    for (const tc of toArray(
      suiteNode.testcase
    )) {
      if (!tc || typeof tc !== "object") {
        continue;
      }
      const name = String(tc["@_name"] ?? "unnamed test").trim();
      const className = tc["@_classname"] ? String(tc["@_classname"]) : suiteName;
      const file = tc["@_file"] ? String(tc["@_file"]) : suiteFile;
      const timeSec = Number.parseFloat(String(tc["@_time"] ?? "0"));
      const durationMs = Number.isFinite(timeSec) && timeSec >= 0 ? Math.round(timeSec * 1e3) : 0;
      let status = "passed";
      if ("failure" in tc || "error" in tc) {
        status = "failed";
      } else if ("skipped" in tc) {
        status = "skipped";
      }
      cases.push({
        name,
        suite: className,
        file,
        durationMs,
        status
      });
    }
    for (const nested of toArray(
      suiteNode.testsuite
    )) {
      if (nested && typeof nested === "object") {
        extractSuite(nested, suiteName);
      }
    }
  }
  if (parsed.testsuites && typeof parsed.testsuites === "object") {
    const root = parsed.testsuites;
    for (const suite of toArray(
      root.testsuite
    )) {
      if (suite && typeof suite === "object") {
        extractSuite(suite);
      }
    }
  } else if (parsed.testsuite && typeof parsed.testsuite === "object") {
    extractSuite(parsed.testsuite);
  }
  return cases;
}
function jestCases(parsed) {
  const cases = [];
  for (const fileResult of parsed.testResults ?? []) {
    const fileName = fileResult.name ?? "unknown-file";
    for (const assertion of fileResult.assertionResults ?? []) {
      const ancestors = assertion.ancestorTitles ?? [];
      const suite = ancestors.length > 0 ? ancestors.join(" > ") : fileName;
      const name = assertion.title || assertion.fullName || "unnamed test";
      const rawDuration = assertion.duration ?? 0;
      const durationMs = typeof rawDuration === "number" && Number.isFinite(rawDuration) && rawDuration >= 0 ? Math.round(rawDuration) : 0;
      let status = "passed";
      if (assertion.status === "failed") {
        status = "failed";
      } else if (assertion.status === "pending" || assertion.status === "skipped" || assertion.status === "todo") {
        status = "skipped";
      }
      cases.push({
        name,
        suite,
        file: fileName,
        durationMs,
        status
      });
    }
  }
  return cases;
}
function playwrightCases(suites) {
  const cases = [];
  function visit(node, parents, parentFile) {
    const titles = node.title ? [...parents, node.title] : parents;
    const file = node.file ?? parentFile;
    for (const spec of node.specs ?? []) {
      for (const test of spec.tests) {
        const last = test.results.at(-1);
        if (!last && test.status !== "skipped") continue;
        const durationMs = test.results.reduce((sum, result) => sum + (Number.isFinite(result.duration) && result.duration > 0 ? result.duration : 0), 0);
        const outcome = test.status ?? last?.status;
        const passed = outcome === "expected" || outcome === "flaky" || outcome === "passed";
        cases.push({
          name: spec.title,
          suite: titles.join(" > ") || spec.file || file || "unknown-suite",
          file: spec.file ?? file,
          durationMs: Math.round(durationMs),
          status: passed ? "passed" : outcome === "skipped" ? "skipped" : "failed"
        });
      }
    }
    for (const child of node.suites ?? []) visit(child, titles, file);
  }
  for (const suite of suites) visit(suite, []);
  return cases;
}
function ctrfCases(tests) {
  const cases = [];
  for (const test of tests) {
    if (!test || typeof test.name !== "string" || !test.name || !["passed", "failed", "skipped", "pending", "other"].includes(test.status)) continue;
    const file = typeof test.filePath === "string" ? test.filePath : void 0;
    const suite = Array.isArray(test.suite) ? test.suite.join(" > ") : test.suite;
    cases.push({
      name: test.name,
      suite: typeof suite === "string" && suite || file || "unknown-suite",
      file,
      durationMs: typeof test.duration === "number" && Number.isFinite(test.duration) && test.duration >= 0 ? Math.round(test.duration) : 0,
      // The leaderboard has no separate pending or indeterminate outcome.
      status: test.status === "passed" || test.status === "failed" ? test.status : "skipped"
    });
  }
  return cases;
}
function rustCases(lines) {
  const cases = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    const { type, event, name, exec_time: seconds } = JSON.parse(line);
    if (type !== "test" || typeof name !== "string" || !name || !["ok", "failed", "ignored"].includes(event)) continue;
    const duration = typeof seconds === "number" ? seconds * 1e3 : 0;
    const separator = name.lastIndexOf("::");
    cases.push({
      name,
      suite: separator > 0 ? name.slice(0, separator) : "libtest",
      durationMs: Number.isFinite(duration) && duration > 0 ? Math.round(duration) : 0,
      status: event === "ok" ? "passed" : event === "failed" ? "failed" : "skipped"
    });
  }
  return cases;
}
function parseJsonReport(content) {
  const trimmed = content.trim();
  const newline = trimmed.indexOf("\n");
  const first = newline < 0 ? trimmed : trimmed.slice(0, newline).trimEnd();
  let header;
  if (first.endsWith("}")) {
    try {
      header = JSON.parse(first);
    } catch {
    }
  }
  if (typeof header?.Action === "string") {
    const cases = [];
    for (const line of trimmed.split("\n")) {
      if (!line.trim()) continue;
      const { Action, Package, Test, Elapsed } = JSON.parse(line);
      if (typeof Test !== "string" || !Test || typeof Package !== "string" || !["pass", "fail", "skip"].includes(Action)) continue;
      cases.push({
        name: Test,
        suite: Package,
        durationMs: Number.isFinite(Elapsed) && Elapsed > 0 ? Math.round(Elapsed * 1e3) : 0,
        status: Action === "pass" ? "passed" : Action === "skip" ? "skipped" : "failed"
      });
    }
    return cases;
  }
  if ((header?.type === "suite" || header?.type === "test") && typeof header.event === "string") {
    return rustCases(trimmed.split("\n"));
  }
  const report = newline < 0 && header ? header : JSON.parse(content);
  if (report.testResults) return jestCases(report);
  if (Array.isArray(report.suites)) return playwrightCases(report.suites);
  if (Array.isArray(report.results?.tests)) return ctrfCases(report.results.tests);
  return [];
}
function parseTestReports(options) {
  const files = resolveReportFiles(options.patterns, options.cwd);
  if (files.length === 0) {
    return null;
  }
  const allCases = [];
  const parsedFiles = [];
  const baseCwd = options.cwd ?? process.cwd();
  for (const filePath of files) {
    const content = (0, import_node_fs2.readFileSync)(filePath, "utf8");
    const ext = (0, import_node_path2.extname)(filePath).toLowerCase();
    let parsed = [];
    if (ext === ".xml" || content.trimStart().startsWith("<")) {
      parsed = parseJunitXml(content);
    } else if (ext === ".json" || content.trimStart().startsWith("{")) {
      parsed = parseJsonReport(content);
    }
    if (parsed.length > 0) {
      allCases.push(...parsed);
      parsedFiles.push((0, import_node_path2.relative)(baseCwd, filePath).replace(/\\/g, "/"));
    }
  }
  if (parsedFiles.length === 0) {
    return null;
  }
  const totalTests = allCases.length;
  const failedTests = allCases.filter((c) => c.status === "failed").length;
  const skippedTests = allCases.filter((c) => c.status === "skipped").length;
  const totalDurationMs = allCases.reduce((sum, c) => sum + c.durationMs, 0);
  const slowTestsCount = allCases.filter(
    (c) => c.durationMs >= options.slowTestThresholdMs
  ).length;
  const sorted = [...allCases].sort((a, b) => b.durationMs - a.durationMs);
  const slowestTests = sorted.slice(0, Math.max(1, options.topSlowTests));
  return {
    filesParsed: parsedFiles,
    totalTests,
    failedTests,
    skippedTests,
    totalDurationMs,
    slowTestsCount,
    slowTestThresholdMs: options.slowTestThresholdMs,
    slowestTests
  };
}

// src/budget.ts
function evaluateBudgetGates(ci, bloat, thresholds) {
  const violations = [];
  if (thresholds.maxDurationIncreasePct > 0 && ci.baseline && ci.baseline.durationDeltaPct > thresholds.maxDurationIncreasePct) {
    violations.push({
      gate: "duration-increase",
      message: `CI duration increased by +${ci.baseline.durationDeltaPct}% over \`${ci.baseline.baseBranch}\` baseline (limit: +${thresholds.maxDurationIncreasePct}%).`
    });
  }
  if (thresholds.maxCostUsd > 0 && ci.currentRun && ci.currentRun.totalEstimatedCostUsd > thresholds.maxCostUsd) {
    violations.push({
      gate: "max-cost",
      message: `Estimated CI compute cost is $${ci.currentRun.totalEstimatedCostUsd.toFixed(4)} (limit: $${thresholds.maxCostUsd.toFixed(4)}).`
    });
  }
  if (thresholds.maxBloatFindings >= 0 && bloat) {
    const highSeverityCount = bloat.findings.filter((f) => f.severity === "high").length;
    if (highSeverityCount > thresholds.maxBloatFindings) {
      violations.push({
        gate: "bloat-findings",
        message: `Detected ${highSeverityCount} high-severity test bloat findings (limit: ${thresholds.maxBloatFindings}).`
      });
    }
  }
  return {
    exceeded: violations.length > 0,
    violations
  };
}

// src/reporter.ts
var STICKY_COMMENT_MARKER = "<!-- ci-bloat-guard -->";
function formatDurationSec(seconds) {
  const abs = Math.abs(Math.round(seconds));
  const mins = Math.floor(abs / 60);
  const secs = abs % 60;
  const sign = seconds < 0 ? "-" : "";
  if (mins === 0) {
    return `${sign}${secs}s`;
  }
  return `${sign}${mins}m ${secs}s`;
}
function formatDurationMs(ms) {
  if (ms < 1e3) {
    return `${Math.round(ms)}ms`;
  }
  return `${(ms / 1e3).toFixed(2)}s`;
}
function formatSignedDelta(value, suffix = "") {
  const sign = value > 0 ? "+" : "";
  return `${sign}${value}${suffix}`;
}
function formatUsd(value, signed = false) {
  const sign = signed && value > 0 ? "+" : value < 0 ? "-" : "";
  return `${sign}$${Math.abs(value).toFixed(4)}`;
}
function formatMonthlyUsd(value, signed = false) {
  const abs = Math.abs(value);
  const sign = signed && value > 0 ? "+" : value < 0 ? "-" : "";
  const decimals = abs === 0 || abs >= 0.01 ? 2 : 4;
  return `${sign}$${abs.toFixed(decimals)}`;
}
function escapeCell(input) {
  return input.replace(/\|/g, "\\|").replace(/\r?\n/g, " ").trim();
}
function severityBadge(severity) {
  if (severity === "high") {
    return "\u{1F534} High";
  }
  if (severity === "medium") {
    return "\u{1F7E0} Medium";
  }
  return "\u{1F7E1} Low";
}
function renderMarkdownReport(report) {
  const lines = [STICKY_COMMENT_MARKER];
  const highFindings = report.bloat?.findings.filter((f) => f.severity === "high").length ?? 0;
  const mediumFindings = report.bloat?.findings.filter((f) => f.severity === "medium").length ?? 0;
  const totalFindings = report.bloat?.findings.length ?? 0;
  const failedTests = report.tests?.failedTests ?? 0;
  let statusBadge = "\u2705 Healthy";
  if (report.budget.exceeded) {
    statusBadge = "\u{1F6A8} Budget Gate Exceeded";
  } else if (failedTests > 0) {
    statusBadge = "\u274C Test Failures Detected";
  } else if (highFindings > 0 || mediumFindings > 0 || (report.tests?.slowTestsCount ?? 0) > 0) {
    statusBadge = "\u26A0\uFE0F Bloat / Slowness Warnings";
  }
  lines.push(`## \u{1F6E1}\uFE0F CI Bloat Guard \u2014 ${statusBadge}`);
  lines.push("");
  if (report.budget.exceeded) {
    lines.push("> [!CAUTION]");
    lines.push("> **Budget gate exceeded:**");
    for (const v of report.budget.violations) {
      lines.push(`> - ${v.message}`);
    }
    lines.push("");
  }
  if (failedTests > 0) {
    lines.push("> [!WARNING]");
    lines.push(
      `> **${failedTests} test(s) failed** in the parsed test report(s). Fix failing tests before evaluating CI speedups.`
    );
    lines.push("");
  }
  const kpiRows = [];
  if (report.ci.currentRun && report.ci.currentRun.jobs.length > 0) {
    const run = report.ci.currentRun;
    const base = report.ci.baseline;
    const baseLabel = base?.source === "recent-prs" ? "recent PRs avg" : base ? `\`${base.baseBranch}\` avg` : "";
    const computeDeltaText = base ? `${formatSignedDelta(base.durationDeltaSec, "s")} (${formatSignedDelta(base.durationDeltaPct, "%")}) vs ${baseLabel} (${formatDurationSec(base.avgDurationSec)}, n=${base.sampleCount})` : "Sum across completed jobs (no baseline yet)";
    const wallClockDeltaText = base ? `${formatSignedDelta(base.wallClockDeltaSec, "s")} vs ${baseLabel} (${formatDurationSec(base.avgWallClockSec)})` : "Earliest start to latest completion";
    const billedDeltaText = base ? `${formatSignedDelta(base.billedMinutesDelta, " min")} vs avg (${base.avgBilledMinutes} min)` : "Rounded up per job";
    const costDeltaText = base ? `${formatUsd(base.costDeltaUsd, true)} vs avg (${formatUsd(base.avgCostUsd)})` : "Standard runner estimate";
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
      const cadenceNote = proj.source === "configured" ? `~${proj.estimatedMonthlyRuns} runs/mo (configured)` : proj.shortHistory ? `~${proj.estimatedMonthlyRuns} runs/mo (${proj.sampleRuns ?? 0} runs over ${proj.observedDays ?? 0}d, <7d floor)` : `~${proj.estimatedMonthlyRuns} runs/mo (${proj.sampleRuns ?? 0} runs over ${proj.observedDays ?? 30}d)`;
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
    const ratioStr = report.bloat.testToSourceRatio !== null ? `test/src ratio: ${report.bloat.testToSourceRatio}x` : `${report.bloat.addedTestLines} test lines added`;
    const workflowFindings = report.bloat.findings.filter(
      (f) => f.ruleId.startsWith("workflow-")
    ).length;
    const workflowContext = workflowFindings > 0 ? `, ${workflowFindings} workflow cost risk(s)` : "";
    kpiRows.push(
      `| **Test & Workflow Bloat Scan** | \`${totalFindings} findings\` (${highFindings} high) | ${report.bloat.testFilesChanged} test file(s) changed, ${ratioStr}${workflowContext} |`
    );
  }
  if (kpiRows.length > 0) {
    lines.push("| Metric | Current PR | Delta / Context |");
    lines.push("| :--- | :--- | :--- |");
    lines.push(...kpiRows);
    lines.push("");
  }
  if (report.ci.notes.length > 0) {
    for (const note of report.ci.notes) {
      lines.push(`> \u2139\uFE0F ${note}`);
    }
    lines.push("");
  }
  if (report.ci.currentRun && report.ci.currentRun.jobs.length > 0) {
    lines.push("<details>");
    lines.push(
      `<summary><strong>Job Breakdown (${report.ci.currentRun.jobs.length} completed job${report.ci.currentRun.jobs.length === 1 ? "" : "s"} in "${escapeCell(report.ci.currentRun.workflowName)}")</strong></summary>`
    );
    lines.push("");
    lines.push("| Job | Runner | Duration | Billed Min | Est. Cost |");
    lines.push("| :--- | :--- | ---: | ---: | ---: |");
    for (const job of report.ci.currentRun.jobs) {
      lines.push(
        `| ${escapeCell(job.name)} | \`${escapeCell(job.runnerLabel)}\` | ${formatDurationSec(job.durationSec)} | ${job.billedMinutes} | ${formatUsd(job.estimatedCostUsd)} |`
      );
    }
    lines.push("");
    lines.push("</details>");
    lines.push("");
  }
  if (report.tests && report.tests.slowestTests.length > 0) {
    lines.push(
      `### \u{1F422} Slowest Tests (Top ${report.tests.slowestTests.length} from ${report.tests.filesParsed.length} report file${report.tests.filesParsed.length === 1 ? "" : "s"})`
    );
    lines.push("");
    lines.push("| Test | Suite | Duration | Status |");
    lines.push("| :--- | :--- | ---: | :--- |");
    for (const tc of report.tests.slowestTests) {
      const slowFlag = tc.durationMs >= report.tests.slowTestThresholdMs ? " \u{1F422}" : "";
      const statusIcon = tc.status === "failed" ? "\u274C failed" : tc.status === "skipped" ? "\u23ED\uFE0F skipped" : "\u2705 passed";
      lines.push(
        `| \`${escapeCell(tc.name)}\`${slowFlag} | ${escapeCell(tc.suite)} | ${formatDurationMs(tc.durationMs)} | ${statusIcon} |`
      );
    }
    lines.push("");
  }
  if (report.bloat) {
    if (report.bloat.findings.length > 0) {
      lines.push("### \u{1F50D} Test & Workflow Bloat Findings");
      lines.push("");
      lines.push("| Severity | Rule | Location | Details & Recommendation |");
      lines.push("| :--- | :--- | :--- | :--- |");
      for (const f of report.bloat.findings) {
        const loc = f.line ? `\`${escapeCell(f.file)}:${f.line}\`` : `\`${escapeCell(f.file)}\``;
        lines.push(
          `| ${severityBadge(f.severity)} | \`${f.ruleId}\` | ${loc} | ${escapeCell(f.message)} *Fix:* ${escapeCell(f.suggestion)} |`
        );
      }
      lines.push("");
    } else {
      lines.push("### \u{1F50D} Test & Workflow Bloat Findings");
      lines.push("");
      lines.push(
        `No test or workflow bloat anti-patterns detected across ${report.bloat.filesScanned} changed file(s).`
      );
      lines.push("");
    }
  }
  lines.push(
    `<sub>Generated by <strong>ci-bloat-guard</strong> \u2022 Rates are estimated from GitHub standard runner tiers (public repos have free standard minutes).</sub>`
  );
  return lines.join("\n");
}

// src/cli.ts
var MAX_TEXT_READ_BYTES = 2 * 1024 * 1024;
function getArgValue(args, flag) {
  const idx = args.indexOf(flag);
  if (idx >= 0 && idx + 1 < args.length) {
    return args[idx + 1];
  }
  return void 0;
}
function hasFlag(args, flag) {
  return args.includes(flag);
}
function printHelp(stdout) {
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
function collectUntrackedDiffFiles(cwd, testFilePatterns = []) {
  const customPatterns = compilePathGlobs(testFilePatterns);
  let rawList = "";
  try {
    rawList = (0, import_node_child_process.execFileSync)("git", ["ls-files", "--others", "--exclude-standard"], {
      cwd,
      encoding: "utf8",
      maxBuffer: 10 * 1024 * 1024,
      stdio: ["ignore", "pipe", "pipe"]
    });
  } catch {
    return [];
  }
  const untrackedPaths = rawList.split(/\r?\n/).map((p) => p.trim()).filter(Boolean);
  const files = [];
  for (const relPath of untrackedPaths) {
    const absPath = (0, import_node_path3.resolve)(cwd, relPath);
    if (!(0, import_node_fs3.existsSync)(absPath)) {
      continue;
    }
    const stats = (0, import_node_fs3.statSync)(absPath);
    if (!stats.isFile()) {
      continue;
    }
    const isWorkflow = isWorkflowFile(relPath);
    const isFixture = !isWorkflow && isFixtureOrSnapshotFile(relPath);
    const isTest = !isWorkflow && !isFixture && isTestFile(relPath, customPatterns);
    const isSource = !isWorkflow && !isFixture && !isTest && isSourceCodeFile(relPath);
    let patch;
    let additions = 0;
    if ((isWorkflow || isTest || isSource) && stats.size <= MAX_TEXT_READ_BYTES) {
      const content = (0, import_node_fs3.readFileSync)(absPath, "utf8");
      if (!content.includes("\0")) {
        const normalized = content.endsWith("\r\n") ? content.slice(0, -2) : content.endsWith("\n") ? content.slice(0, -1) : content;
        const lines = normalized.length === 0 ? [] : normalized.split(/\r?\n/);
        additions = lines.length;
        if ((isWorkflow || isTest) && lines.length > 0) {
          patch = `@@ -0,0 +1,${lines.length} @@
${lines.map((l) => `+${l}`).join("\n")}`;
        }
      }
    }
    files.push({
      filename: relPath,
      status: "added",
      additions,
      deletions: 0,
      patch,
      sizeBytes: stats.size
    });
  }
  return files;
}
function runCli(argv = process.argv.slice(2), cwd = process.cwd()) {
  let capturedOutput = "";
  const capture = (msg) => {
    capturedOutput += capturedOutput ? `
${msg}` : msg;
  };
  if (hasFlag(argv, "--help") || hasFlag(argv, "-h")) {
    printHelp(capture);
    return { exitCode: 0, output: capturedOutput };
  }
  const baseRef = getArgValue(argv, "--base") ?? "HEAD";
  const reportsArg = getArgValue(argv, "--reports") ?? "";
  const testFilePatterns = splitReportPaths(getArgValue(argv, "--test-file-patterns") ?? "");
  const slowMs = Number(getArgValue(argv, "--slow-ms") ?? "2000");
  const maxFixtureKb = Number(getArgValue(argv, "--max-fixture-kb") ?? "100");
  const maxBloatFindings = Number(getArgValue(argv, "--max-bloat-findings") ?? "-1");
  const enableWorkflowScan = !hasFlag(argv, "--no-workflow-scan");
  const ignorePaths = splitReportPaths(getArgValue(argv, "--ignore-paths") ?? "");
  const disabledRules = splitReportPaths(getArgValue(argv, "--disabled-rules") ?? "");
  const warnings = [];
  const asJson = hasFlag(argv, "--json");
  let rawDiff = "";
  let diffNote = `Local CLI mode: scanned git diff against \`${baseRef}\` plus untracked files.`;
  try {
    rawDiff = (0, import_node_child_process.execFileSync)("git", ["diff", "--unified=3", baseRef], {
      cwd,
      encoding: "utf8",
      maxBuffer: 25 * 1024 * 1024,
      stdio: ["ignore", "pipe", "pipe"]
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
    warn: (message) => warnings.push(message)
  });
  const reportPatterns = splitReportPaths(reportsArg);
  const tests = reportPatterns.length > 0 ? parseTestReports({
    patterns: reportPatterns,
    slowTestThresholdMs: Number.isFinite(slowMs) ? slowMs : 2e3,
    topSlowTests: 10,
    cwd
  }) : null;
  const notes = [diffNote, ...warnings];
  if (reportPatterns.length > 0 && !tests) {
    notes.push(
      `Configured \`--reports\` (${reportPatterns.join(", ")}) matched 0 readable test report files.`
    );
  }
  const ci = {
    currentRun: null,
    baseline: null,
    notes
  };
  const budget = evaluateBudgetGates(ci, bloat, {
    maxDurationIncreasePct: 0,
    maxCostUsd: 0,
    maxBloatFindings: Number.isFinite(maxBloatFindings) ? maxBloatFindings : -1
  });
  const report = {
    ci,
    tests,
    bloat,
    budget,
    generatedAtIso: (/* @__PURE__ */ new Date()).toISOString()
  };
  if (asJson) {
    capture(JSON.stringify(report, null, 2));
  } else {
    capture(renderMarkdownReport(report));
  }
  return {
    exitCode: budget.exceeded ? 1 : 0,
    output: capturedOutput,
    report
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
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  collectUntrackedDiffFiles,
  runCli
});
