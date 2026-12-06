import { existsSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import path from "node:path";
import type {
  ConsolidatedABReport,
  FeedbackFile,
  LiveJobState,
  PersonaSuite,
  RunDetail,
  RunStatus,
  RunSummary,
} from "./types";

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

export function getProjectRoot(): string {
  const cwd = process.cwd();
  // When Next.js runs inside `web/`, the Python project root is `..`
  if (existsSync(path.join(cwd, "pyproject.toml"))) {
    return cwd;
  }
  const parent = path.resolve(cwd, "..");
  if (existsSync(path.join(parent, "pyproject.toml"))) {
    return parent;
  }
  return parent;
}

export function getRunsRoot(): string {
  const envRoot = process.env.AB_RUNS_ROOT;
  if (envRoot) {
    return path.isAbsolute(envRoot)
      ? envRoot
      : path.resolve(getProjectRoot(), envRoot);
  }
  return path.join(getProjectRoot(), "runs");
}

export function assertSafeRunId(runId: string): string {
  if (!SAFE_ID_REGEX.test(runId)) {
    throw new Error("Invalid runId format.");
  }
  return runId;
}

function readJsonSafe<T>(filePath: string): T | null {
  try {
    if (!existsSync(filePath)) return null;
    return JSON.parse(readFileSync(filePath, "utf-8")) as T;
  } catch {
    return null;
  }
}

function readTextSafe(filePath: string): string | null {
  try {
    if (!existsSync(filePath)) return null;
    return readFileSync(filePath, "utf-8");
  } catch {
    return null;
  }
}

function parseRunTimestamp(runId: string, dirPath: string): string {
  const m = /^(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})(\d{2})/.exec(runId);
  if (m) {
    const [, y, mo, d, h, mi, s] = m;
    return `${y}-${mo}-${d}T${h}:${mi}:${s}Z`;
  }
  try {
    return statSync(dirPath).mtime.toISOString();
  } catch {
    return new Date().toISOString();
  }
}

export function listRuns(activeJobs: Map<string, LiveJobState>): RunSummary[] {
  const runsRoot = getRunsRoot();
  if (!existsSync(/*turbopackIgnore: true*/ runsRoot)) {
    return [];
  }

  const entries = readdirSync(/*turbopackIgnore: true*/ runsRoot, { withFileTypes: true }).filter(
    (entry) => entry.isDirectory() && SAFE_ID_REGEX.test(entry.name)
  );

  const seen = new Set<string>();
  const summaries: RunSummary[] = [];

  for (const entry of entries) {
    const runId = entry.name;
    seen.add(runId);
    const runDir = path.join(runsRoot, runId);
    const personas = readJsonSafe<PersonaSuite>(
      path.join(runDir, "personas", "personas.json")
    );
    const report = readJsonSafe<ConsolidatedABReport>(
      path.join(runDir, "reports", "consolidated_ab_report.json")
    );
    const feedbackDir = path.join(runDir, "feedback");
    const feedbackCount = existsSync(feedbackDir)
      ? readdirSync(feedbackDir).filter((f) => f.endsWith(".md")).length
      : 0;

    const liveJob = activeJobs.get(runId);
    let status: RunStatus = "partial";
    if (liveJob?.status === "running") {
      status = "running";
    } else if (liveJob?.status === "failed" && !report) {
      status = "failed";
    } else if (report) {
      status = "completed";
    }

    summaries.push({
      runId,
      targetUrl:
        report?.target_url ??
        personas?.target_url ??
        liveJob?.targetUrl ??
        "Unknown URL",
      createdAt: liveJob?.startedAt ?? parseRunTimestamp(runId, runDir),
      status,
      personaCount: personas?.personas.length ?? 0,
      feedbackCount,
      overallUxScore: report ? report.overall_ux_score : null,
      abTestCount: report?.ab_test_suggestions.length ?? 0,
    });
  }

  // Include active jobs whose run directory hasn't been created yet
  for (const [runId, job] of activeJobs.entries()) {
    if (!seen.has(runId)) {
      summaries.push({
        runId,
        targetUrl: job.targetUrl,
        createdAt: job.startedAt,
        status: job.status === "failed" ? "failed" : "running",
        personaCount: 0,
        feedbackCount: 0,
        overallUxScore: null,
        abTestCount: 0,
      });
    }
  }

  return summaries.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getRunDetail(
  runId: string,
  liveJob: LiveJobState | null
): RunDetail | null {
  const safeId = assertSafeRunId(runId);
  const runsRoot = getRunsRoot();
  const runDir = path.resolve(/*turbopackIgnore: true*/ runsRoot, safeId);
  if (!runDir.startsWith(path.resolve(/*turbopackIgnore: true*/ runsRoot) + path.sep)) {
    throw new Error("Path traversal blocked.");
  }

  const dirExists = existsSync(runDir);
  if (!dirExists && !liveJob) {
    return null;
  }

  const personas = readJsonSafe<PersonaSuite>(
    path.join(runDir, "personas", "personas.json")
  );
  const personasMarkdown = readTextSafe(
    path.join(runDir, "personas", "personas.md")
  );
  const report = readJsonSafe<ConsolidatedABReport>(
    path.join(runDir, "reports", "consolidated_ab_report.json")
  );
  const reportMarkdown = readTextSafe(
    path.join(runDir, "reports", "consolidated_ab_report.md")
  );

  const feedbackDir = path.join(runDir, "feedback");
  const feedbackFiles: FeedbackFile[] = [];
  if (existsSync(feedbackDir)) {
    for (const file of readdirSync(feedbackDir).sort()) {
      if (!file.endsWith(".md")) continue;
      const content = readTextSafe(path.join(feedbackDir, file));
      if (content !== null) {
        feedbackFiles.push({
          personaId: file.replace(/\.md$/, ""),
          filename: file,
          content,
        });
      }
    }
  }

  let status: RunStatus = "partial";
  if (liveJob?.status === "running") {
    status = "running";
  } else if (liveJob?.status === "failed" && !report) {
    status = "failed";
  } else if (report) {
    status = "completed";
  }

  const summary: RunSummary = {
    runId: safeId,
    targetUrl:
      report?.target_url ??
      personas?.target_url ??
      liveJob?.targetUrl ??
      "Unknown URL",
    createdAt: liveJob?.startedAt ?? parseRunTimestamp(safeId, runDir),
    status,
    personaCount: personas?.personas.length ?? 0,
    feedbackCount: feedbackFiles.length,
    overallUxScore: report ? report.overall_ux_score : null,
    abTestCount: report?.ab_test_suggestions.length ?? 0,
  };

  return {
    summary,
    personas,
    personasMarkdown,
    report,
    reportMarkdown,
    feedbackFiles,
    liveJob,
  };
}

export function deleteRunDirectory(runId: string): boolean {
  const safeId = assertSafeRunId(runId);
  const runsRoot = path.resolve(/*turbopackIgnore: true*/ getRunsRoot());
  const target = path.resolve(/*turbopackIgnore: true*/ runsRoot, safeId);
  if (!target.startsWith(runsRoot + path.sep)) {
    throw new Error("Path traversal blocked.");
  }
  if (!existsSync(target)) {
    return false;
  }
  rmSync(target, { recursive: true, force: true });
  return true;
}
