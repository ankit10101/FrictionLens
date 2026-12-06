import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { EventEmitter } from "node:events";
import { getProjectRoot } from "./runs";
import type { FriendlyStep, LiveJobState, VisitorProgress } from "./types";

export interface StartJobInput {
  url: string;
  personas: number;
  concurrency: number;
  context?: string;
  prescan: boolean;
}

interface JobRegistry {
  jobs: Map<string, LiveJobState>;
  emitter: EventEmitter;
}

const globalForJobs = globalThis as unknown as {
  __abTestJobRegistry?: JobRegistry;
};

function getRegistry(): JobRegistry {
  if (!globalForJobs.__abTestJobRegistry) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(50);
    globalForJobs.__abTestJobRegistry = {
      jobs: new Map<string, LiveJobState>(),
      emitter,
    };
  }
  return globalForJobs.__abTestJobRegistry;
}

export function getActiveJobsMap(): Map<string, LiveJobState> {
  return getRegistry().jobs;
}

export function getJob(runId: string): LiveJobState | null {
  return getRegistry().jobs.get(runId) ?? null;
}

export function subscribeToJob(
  runId: string,
  listener: (state: LiveJobState) => void
): () => void {
  const { emitter } = getRegistry();
  const eventName = `job:${runId}`;
  emitter.on(eventName, listener);
  return () => {
    emitter.off(eventName, listener);
  };
}

function generateRunId(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const datePart = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}`;
  const timePart = `${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}`;
  const hex = randomBytes(3).toString("hex");
  return `${datePart}_${timePart}_${hex}`;
}

function cloneState(job: LiveJobState): LiveJobState {
  return {
    ...job,
    steps: job.steps.map((s) => ({ ...s })),
    visitors: job.visitors.map((v) => ({ ...v })),
  };
}

function buildInitialSteps(personaCount: number): FriendlyStep[] {
  return [
    {
      id: "personas",
      title: "Create customer profiles",
      subtitle: `Designing ${personaCount} realistic visitors with distinct goals`,
      status: "active",
    },
    {
      id: "browsing",
      title: "Visit & test your website",
      subtitle: "Each visitor will explore the site and note friction points",
      status: "pending",
    },
    {
      id: "report",
      title: "Prepare insights & A/B test ideas",
      subtitle: "Summarizing learnings and recommended experiments",
      status: "pending",
    },
  ];
}

function applyProgressLine(
  job: LiveJobState,
  line: string,
  expectedPersonas: number
): boolean {
  const setStep = (
    id: FriendlyStep["id"],
    patch: Partial<FriendlyStep>
  ) => {
    const step = job.steps.find((s) => s.id === id);
    if (step) Object.assign(step, patch);
  };

  // Stage 1 started
  if (line.includes("[Stage 1] Generating")) {
    job.stage = "Creating customer profiles";
    job.progressPercent = Math.max(job.progressPercent, 10);
    setStep("personas", { status: "active" });
    return true;
  }

  // Stage 1 finished
  const genMatch = /\[Stage 1\] Generated (\d+) personas:/.exec(line);
  if (genMatch) {
    const count = Number(genMatch[1]);
    job.stage = "Visitors testing your website";
    job.progressPercent = Math.max(job.progressPercent, 25);
    setStep("personas", {
      status: "done",
      subtitle: `Created ${count} customer profiles`,
    });
    setStep("browsing", {
      status: "active",
      subtitle: `0 of ${count} visitors completed`,
    });
    return true;
  }

  // Stage 2 persona started
  const startMatch = /\[Stage 2\] Starting persona '([^']+)' \((.+)\)\.\.\./.exec(
    line
  );
  if (startMatch) {
    const [, id, displayName] = startMatch;
    job.stage = "Visitors testing your website";
    if (!job.visitors.some((v) => v.id === id)) {
      job.visitors.push({ id, displayName, status: "active" });
    }
    const doneCount = job.visitors.filter((v) => v.status !== "active").length;
    const activeCount = job.visitors.filter((v) => v.status === "active").length;
    const total = Math.max(expectedPersonas, job.visitors.length, 1);
    const computed = 25 + Math.round(((doneCount + activeCount * 0.25) / total) * 55);
    job.progressPercent = Math.max(job.progressPercent, Math.min(78, computed));
    return true;
  }

  // Stage 2 persona finished
  const finishMatch =
    /\[Stage 2\] Finished persona '([^']+)' \(goal_achieved=(True|False)\)\./.exec(
      line
    );
  if (finishMatch) {
    const [, id, achievedRaw] = finishMatch;
    const visitor = job.visitors.find((v) => v.id === id);
    const status: VisitorProgress["status"] =
      achievedRaw === "True" ? "achieved" : "blocked";
    if (visitor) {
      visitor.status = status;
    } else {
      job.visitors.push({ id, displayName: id, status });
    }
    const doneCount = job.visitors.filter((v) => v.status !== "active").length;
    const activeCount = job.visitors.filter((v) => v.status === "active").length;
    const total = Math.max(expectedPersonas, job.visitors.length, 1);
    const computed = 25 + Math.round(((doneCount + activeCount * 0.25) / total) * 55);
    job.progressPercent = Math.max(job.progressPercent, Math.min(80, computed));
    setStep("browsing", {
      status: "active",
      subtitle: `${doneCount} of ${expectedPersonas} visitors completed`,
    });
    return true;
  }

  // Stage 2 persona ended early
  const earlyMatch = /\[Stage 2\] Persona '([^']+)' ended early:/.exec(line);
  if (earlyMatch) {
    const [, id] = earlyMatch;
    const visitor = job.visitors.find((v) => v.id === id);
    if (visitor) {
      visitor.status = "ended";
    }
    const doneCount = job.visitors.filter((v) => v.status !== "active").length;
    const total = Math.max(expectedPersonas, job.visitors.length, 1);
    const computed = 25 + Math.round((doneCount / total) * 55);
    job.progressPercent = Math.max(job.progressPercent, Math.min(80, computed));
    setStep("browsing", {
      status: "active",
      subtitle: `${doneCount} of ${expectedPersonas} visitors completed`,
    });
    return true;
  }

  // Stage 3 started
  if (line.includes("[Stage 3] Analyzing feedback")) {
    job.stage = "Preparing insights & A/B test ideas";
    job.progressPercent = Math.max(job.progressPercent, 85);
    setStep("browsing", {
      status: "done",
      subtitle: `All ${job.visitors.length || expectedPersonas} visitors finished testing`,
    });
    setStep("report", {
      status: "active",
      subtitle: "Synthesizing findings and writing A/B test recommendations",
    });
    return true;
  }

  // Stage 3 completed
  if (line.includes("[Stage 3] Consolidated report completed")) {
    job.stage = "Finalizing report";
    job.progressPercent = Math.max(job.progressPercent, 96);
    setStep("report", {
      status: "done",
      subtitle: "UX report and A/B test suggestions ready",
    });
    return true;
  }

  return false;
}

export function startPipelineJob(input: StartJobInput): LiveJobState {
  const { jobs, emitter } = getRegistry();
  const runId = generateRunId();

  const normalizedUrl = input.url.trim().includes("://")
    ? input.url.trim()
    : `https://${input.url.trim()}`;

  const job: LiveJobState = {
    runId,
    targetUrl: normalizedUrl,
    status: "running",
    stage: "Starting website review",
    progressPercent: 8,
    startedAt: new Date().toISOString(),
    finishedAt: null,
    exitCode: null,
    steps: buildInitialSteps(input.personas),
    visitors: [],
  };
  jobs.set(runId, job);

  const args = [
    "run",
    "--no-sync",
    "ab-test-agents",
    "--url",
    normalizedUrl,
    "--personas",
    String(input.personas),
    "--concurrency",
    String(input.concurrency),
    "--run-id",
    runId,
  ];
  if (input.context && input.context.trim().length > 0) {
    args.push("--context", input.context.trim());
  }
  if (!input.prescan) {
    args.push("--no-prescan");
  }

  const projectRoot = getProjectRoot();
  const child = spawn("uv", args, {
    cwd: projectRoot,
    env: { ...process.env, PYTHONIOENCODING: "utf-8" },
    windowsHide: true,
  });

  const handleChunk = (chunk: Buffer) => {
    const lines = chunk
      .toString("utf-8")
      .split(/\r?\n/)
      .map((l) => l.trimEnd())
      .filter((l) => l.length > 0);
    let changed = false;
    for (const line of lines) {
      if (applyProgressLine(job, line, input.personas)) {
        changed = true;
      }
    }
    if (changed) {
      emitter.emit(`job:${runId}`, cloneState(job));
    }
  };

  child.stdout.on("data", handleChunk);
  child.stderr.on("data", handleChunk);

  child.on("error", () => {
    job.status = "failed";
    job.finishedAt = new Date().toISOString();
    job.exitCode = -1;
    job.stage = "Could not start the website review";
    const activeStep = job.steps.find((s) => s.status === "active");
    if (activeStep) {
      activeStep.status = "error";
      activeStep.subtitle = "Something went wrong starting this step";
    }
    emitter.emit(`job:${runId}`, cloneState(job));
  });

  child.on("close", (code) => {
    job.exitCode = code ?? -1;
    job.finishedAt = new Date().toISOString();
    if (code === 0) {
      job.status = "completed";
      job.stage = "Audit complete";
      job.progressPercent = 100;
      for (const step of job.steps) {
        step.status = "done";
      }
    } else {
      job.status = "failed";
      job.stage = "Review ended before completion";
      const activeStep = job.steps.find((s) => s.status === "active");
      if (activeStep) {
        activeStep.status = "error";
        activeStep.subtitle = "This step could not be completed";
      }
    }
    emitter.emit(`job:${runId}`, cloneState(job));
  });

  return job;
}
