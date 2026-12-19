"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  Activity,
  AlertCircle,
  ArrowDown,
  ArrowRight,
  CheckCircle2,
  Clock,
  Compass,
  ExternalLink,
  FlaskConical,
  Globe,
  History,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";
import type { LiveJobState, RunDetail, RunSummary } from "@/lib/types";
import { AbTestTableAndModal } from "@/components/results/AbTestTableAndModal";
import { PainPointsExplorer } from "@/components/results/PainPointsExplorer";
import { PersonaExplorer } from "@/components/results/PersonaExplorer";
import { RawArtifactsView } from "@/components/results/RawArtifactsView";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { NewAuditDialog } from "./NewAuditDialog";

interface DashboardShellProps {
  initialRuns: RunSummary[];
  initialDetail: RunDetail | null;
}

type TabId = "overview" | "personas" | "pain-points" | "artifacts";

const TABS: Array<{ id: TabId; label: string }> = [
  { id: "overview", label: "Overview & A/B Tests" },
  { id: "personas", label: "Personas & Feedback" },
  { id: "pain-points", label: "Pain Points" },
  { id: "artifacts", label: "Files & JSON" },
];

function formatDeterministicUtc(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "UTC",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

const noopSubscribe = () => () => {};

function FormattedDate({ iso }: { iso: string }) {
  const hydrated = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false
  );

  let text = formatDeterministicUtc(iso);
  if (hydrated) {
    try {
      text = new Intl.DateTimeFormat(undefined, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(iso));
    } catch {
      // keep UTC fallback
    }
  }

  return <time dateTime={iso}>{text}</time>;
}

function statusPill(status: RunSummary["status"]) {
  switch (status) {
    case "completed":
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--success)]">
          <CheckCircle2 size={12} aria-hidden="true" />
          Complete
        </span>
      );
    case "running":
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent)]">
          <Activity size={12} className="animate-pulse" aria-hidden="true" />
          Running
        </span>
      );
    case "failed":
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--danger)]">
          <AlertCircle size={12} aria-hidden="true" />
          Failed
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--warning)]">
          <Clock size={12} aria-hidden="true" />
          Partial
        </span>
      );
  }
}

function ScoreRing({ score }: { score: number }) {
  const clamped = Math.max(0, Math.min(10, score));
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 10) * circumference;
  const strokeColor =
    clamped >= 7.5
      ? "var(--success)"
      : clamped >= 5.5
        ? "var(--warning)"
        : "var(--danger)";

  return (
    <div className="relative inline-flex h-16 w-16 shrink-0 items-center justify-center">
      <svg
        viewBox="0 0 64 64"
        className="h-16 w-16 -rotate-90"
        role="img"
        aria-label={`UX score ${clamped.toFixed(1)} out of 10`}
      >
        <circle
          cx="32"
          cy="32"
          r={radius}
          fill="none"
          stroke="var(--border-subtle)"
          strokeWidth="6"
        />
        <circle
          cx="32"
          cy="32"
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
        />
      </svg>
      <span className="absolute text-sm font-bold text-[var(--text-primary)]">
        {clamped.toFixed(1)}
      </span>
    </div>
  );
}

export function DashboardShell({
  initialRuns,
  initialDetail,
}: DashboardShellProps) {
  const [runs, setRuns] = useState<RunSummary[]>(initialRuns);
  const [selectedRunId, setSelectedRunId] = useState<string>(
    initialDetail?.summary.runId ?? ""
  );
  const [detail, setDetail] = useState<RunDetail | null>(initialDetail);
  const [liveJob, setLiveJob] = useState<LiveJobState | null>(
    initialDetail?.liveJob ?? null
  );
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [newAuditOpen, setNewAuditOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<RunSummary | null>(null);
  const [loadingRun, setLoadingRun] = useState(false);

  // Collapsed by default so the workspace stays calm and uncluttered
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const sidebarId = useId();
  const mobileDrawerTitleId = useId();
  const mobileDrawerRef = useRef<HTMLDialogElement>(null);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);
  const deleteTitleId = useId();
  const tabRefs = useRef<Record<TabId, HTMLButtonElement | null>>({
    overview: null,
    personas: null,
    "pain-points": null,
    artifacts: null,
  });

  const refreshRunsList = useCallback(async () => {
    const res = await fetch("/api/runs", { cache: "no-store" });
    if (!res.ok) return;
    const data = (await res.json()) as { runs: RunSummary[] };
    setRuns(data.runs);
  }, []);

  const loadRunDetail = useCallback(async (runId: string) => {
    if (!runId) {
      setDetail(null);
      setLiveJob(null);
      return;
    }
    setLoadingRun(true);
    try {
      const res = await fetch(`/api/runs/${encodeURIComponent(runId)}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        setDetail(null);
        setLiveJob(null);
        return;
      }
      const data = (await res.json()) as RunDetail;
      setDetail(data);
      setLiveJob(data.liveJob ?? null);
    } finally {
      setLoadingRun(false);
    }
  }, []);

  const handleSelectRun = (runId: string) => {
    setSelectedRunId(runId);
    setActiveTab("overview");
    setMobileDrawerOpen(false);
    void loadRunDetail(runId);
  };

  useEffect(() => {
    if (!selectedRunId) return;
    const shouldStream =
      liveJob?.status === "running" || detail?.summary.status === "running";
    if (!shouldStream) return;

    const es = new EventSource(
      `/api/runs/${encodeURIComponent(selectedRunId)}/stream`
    );
    es.onmessage = (event) => {
      try {
        const state = JSON.parse(event.data) as LiveJobState;
        setLiveJob(state);
        if (state.status !== "running") {
          es.close();
          void refreshRunsList();
          void loadRunDetail(selectedRunId);
        }
      } catch {
        // ignore malformed chunk
      }
    };
    es.onerror = () => {
      es.close();
    };
    return () => {
      es.close();
    };
  }, [
    selectedRunId,
    liveJob?.status,
    detail?.summary.status,
    refreshRunsList,
    loadRunDetail,
  ]);

  useEffect(() => {
    const dialog = deleteDialogRef.current;
    if (!dialog) return;
    if (deleteTarget && !dialog.open) {
      dialog.showModal();
    } else if (!deleteTarget && dialog.open) {
      dialog.close();
    }
  }, [deleteTarget]);

  useEffect(() => {
    const dialog = mobileDrawerRef.current;
    if (!dialog) return;
    if (mobileDrawerOpen && !dialog.open) {
      dialog.showModal();
    } else if (!mobileDrawerOpen && dialog.open) {
      dialog.close();
    }
  }, [mobileDrawerOpen]);

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const targetId = deleteTarget.runId;
    setDeleteTarget(null);
    const res = await fetch(`/api/runs/${encodeURIComponent(targetId)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await refreshRunsList();
      if (selectedRunId === targetId) {
        const remaining = runs.filter((r) => r.runId !== targetId);
        const nextId = remaining[0]?.runId ?? "";
        setSelectedRunId(nextId);
        void loadRunDetail(nextId);
      }
    }
  };

  const handleTabKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    idx: number
  ) => {
    let nextIdx = idx;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % TABS.length;
    else if (e.key === "ArrowLeft")
      nextIdx = (idx - 1 + TABS.length) % TABS.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = TABS.length - 1;
    else return;

    e.preventDefault();
    const nextTab = TABS[nextIdx];
    setActiveTab(nextTab.id);
    tabRefs.current[nextTab.id]?.focus();
  };

  const severityCounts = useMemo(() => {
    const counts = { critical: 0, high: 0, medium: 0, low: 0 };
    const seen = new Set<string>();
    for (const p of detail?.report?.recurring_pain_points ?? []) {
      seen.add(`${p.title.toLowerCase()}::${p.category}`);
      counts[p.severity] += 1;
    }
    for (const o of detail?.report?.persona_outcomes ?? []) {
      for (const p of o.pain_points) {
        const key = `${p.title.toLowerCase()}::${p.category}`;
        if (!seen.has(key)) {
          seen.add(key);
          counts[p.severity] += 1;
        }
      }
    }
    return counts;
  }, [detail]);

  const totalPainPoints =
    severityCounts.critical +
    severityCounts.high +
    severityCounts.medium +
    severityCounts.low;

  const achievedCount = useMemo(() => {
    return (detail?.report?.persona_outcomes ?? []).filter(
      (o) => o.goal_achieved
    ).length;
  }, [detail]);

  const totalPersonasCount =
    detail?.report?.persona_outcomes.length ??
    detail?.personas?.personas.length ??
    0;

  const renderRunList = () => {
    if (runs.length === 0) {
      return (
        <p className="py-6 text-center text-xs text-[var(--text-muted)]">
          No audit runs yet.
        </p>
      );
    }

    return (
      <ul className="space-y-1.5">
        {runs.map((run) => {
          const isActive = run.runId === selectedRunId;
          return (
            <li key={run.runId} className="group relative">
              <button
                type="button"
                onClick={() => handleSelectRun(run.runId)}
                aria-current={isActive ? "page" : undefined}
                className={`w-full rounded-xl border px-3 py-2.5 pr-8 text-left transition cursor-pointer ${
                  isActive
                    ? "border-[var(--accent)]/60 bg-[var(--accent-soft)]"
                    : "border-transparent bg-transparent hover:bg-[var(--bg-subtle)]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  {statusPill(run.status)}
                  {run.overallUxScore !== null && (
                    <span className="font-mono text-xs font-semibold text-[var(--text-secondary)]">
                      {run.overallUxScore.toFixed(1)}
                    </span>
                  )}
                </div>
                <div className="mt-1 truncate text-sm font-medium text-[var(--text-primary)]">
                  {run.targetUrl.replace(/^https?:\/\//, "")}
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                  <FormattedDate iso={run.createdAt} /> · {run.personaCount}p
                </div>
              </button>

              {run.status !== "running" && (
                <button
                  type="button"
                  onClick={() => setDeleteTarget(run)}
                  aria-label={`Delete run ${run.runId}`}
                  className="absolute right-1.5 top-2 inline-flex min-h-[26px] min-w-[26px] items-center justify-center rounded-md text-[var(--text-muted)] opacity-0 transition group-hover:opacity-100 focus:opacity-100 hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] cursor-pointer"
                >
                  <Trash2 size={13} aria-hidden="true" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
    );
  };

  const isGenerating =
    liveJob?.status === "running" ||
    detail?.summary.status === "running" ||
    (liveJob?.status === "completed" && !detail?.report && loadingRun);

  const progressPercent = liveJob?.progressPercent ?? 12;

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1380px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-expanded={sidebarOpen}
              aria-controls={sidebarId}
              aria-label={
                sidebarOpen
                  ? "Collapse audit history sidebar"
                  : "Expand audit history sidebar"
              }
              className="hidden lg:inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {sidebarOpen ? (
                <PanelLeftClose size={15} aria-hidden="true" />
              ) : (
                <PanelLeftOpen size={15} aria-hidden="true" />
              )}
              <span>History ({runs.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-expanded={mobileDrawerOpen}
              aria-label={`Open audit history (${runs.length})`}
              className="inline-flex lg:hidden min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] cursor-pointer"
            >
              <History size={15} aria-hidden="true" />
              <span>{runs.length}</span>
            </button>

            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent)] text-[var(--accent-text)]">
                <FlaskConical size={17} aria-hidden="true" />
              </div>
              <span className="text-sm font-bold tracking-tight text-[var(--text-primary)]">
                FrictionLens
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                void refreshRunsList();
                if (selectedRunId) void loadRunDetail(selectedRunId);
              }}
              aria-label="Refresh runs"
              className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <RefreshCw size={15} aria-hidden="true" />
            </button>
            <ThemeToggle />
            <button
              type="button"
              onClick={() => setNewAuditOpen(true)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-hover)] cursor-pointer"
            >
              <Plus size={15} aria-hidden="true" />
              New Audit
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-[1380px] flex-1 grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-12">
        {sidebarOpen && (
          <aside id={sidebarId} className="hidden lg:block lg:col-span-3">
            <nav
              aria-label="Audit runs"
              className="sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3"
            >
              <div className="mb-2 flex items-center justify-between px-2 pt-1">
                <h2 className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Audit History
                </h2>
                <button
                  type="button"
                  onClick={() => setSidebarOpen(false)}
                  aria-label="Collapse audit history"
                  className="inline-flex min-h-[26px] min-w-[26px] items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <PanelLeftClose size={14} aria-hidden="true" />
                </button>
              </div>
              {renderRunList()}
            </nav>
          </aside>
        )}

        <main
          id="main-content"
          tabIndex={-1}
          className={`space-y-6 focus:outline-none ${
            sidebarOpen ? "lg:col-span-9" : "lg:col-span-12"
          }`}
        >
          {isGenerating ? (
            <section
              aria-label="Website UX review progress"
              className="mx-auto max-w-3xl space-y-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="inline-flex items-center gap-2 rounded-full bg-[var(--accent-soft)] px-3 py-1 text-xs font-semibold text-[var(--accent)]">
                    <Activity size={13} className="animate-pulse" aria-hidden="true" />
                    Review in progress
                  </div>
                  <h1 className="mt-3 text-xl font-bold tracking-tight text-[var(--text-primary)]">
                    {liveJob?.stage ?? "Reviewing your website"}
                  </h1>
                  <p className="mt-1 text-sm text-[var(--text-secondary)]">
                    {liveJob?.targetUrl ?? detail?.summary.targetUrl ?? ""}
                  </p>
                </div>

                <span className="font-mono text-2xl font-bold text-[var(--accent)]">
                  {progressPercent}%
                </span>
              </div>

              {/* Overall Progress Bar */}
              <div className="space-y-2">
                <progress
                  value={progressPercent}
                  max={100}
                  aria-label="Overall UX review progress"
                  className="visually-hidden"
                />
                <div
                  aria-hidden="true"
                  className="h-3 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]"
                >
                  <div
                    className="h-full rounded-full bg-[var(--accent)] transition-all duration-500 ease-out"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <p className="text-xs text-[var(--text-muted)]">
                  Your full report and A/B test recommendations will appear here as soon as all visitors finish.
                </p>
              </div>

              {/* Step-by-step plain-English progress */}
              <ol className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {(liveJob?.steps ?? []).map((step, idx) => (
                  <li
                    key={step.id}
                    className={`rounded-xl border p-4 ${
                      step.status === "active"
                        ? "border-[var(--accent)]/50 bg-[var(--accent-soft)]"
                        : step.status === "done"
                          ? "border-[var(--success)]/35 bg-[var(--success-soft)]"
                          : step.status === "error"
                            ? "border-[var(--danger)]/40 bg-[var(--danger-soft)]"
                            : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--text-muted)]">
                        Step {idx + 1}
                      </span>
                      {step.status === "done" ? (
                        <CheckCircle2
                          size={16}
                          className="text-[var(--success)]"
                          aria-hidden="true"
                        />
                      ) : step.status === "active" ? (
                        <Activity
                          size={16}
                          className="animate-pulse text-[var(--accent)]"
                          aria-hidden="true"
                        />
                      ) : step.status === "error" ? (
                        <AlertCircle
                          size={16}
                          className="text-[var(--danger)]"
                          aria-hidden="true"
                        />
                      ) : (
                        <Clock
                          size={15}
                          className="text-[var(--text-muted)]"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <div className="mt-1.5 text-sm font-semibold text-[var(--text-primary)]">
                      {step.title}
                    </div>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">
                      {step.subtitle}
                    </p>
                  </li>
                ))}
              </ol>

              {/* Individual customer visitor status */}
              {liveJob?.visitors && liveJob.visitors.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[var(--text-muted)]">
                    Visitor Progress
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {liveJob.visitors.map((visitor) => (
                      <div
                        key={visitor.id}
                        className="flex items-start justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs"
                      >
                        <span className="font-medium leading-relaxed text-[var(--text-primary)]">
                          {visitor.displayName}
                        </span>
                        <span
                          className={`shrink-0 pt-0.5 font-semibold ${
                            visitor.status === "achieved"
                              ? "text-[var(--success)]"
                              : visitor.status === "blocked" ||
                                  visitor.status === "ended"
                                ? "text-[var(--warning)]"
                                : "text-[var(--accent)]"
                          }`}
                        >
                          {visitor.status === "achieved"
                            ? "Completed goal"
                            : visitor.status === "blocked"
                              ? "Found friction"
                              : visitor.status === "ended"
                                ? "Stopped early"
                                : "Browsing site..."}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          ) : !detail && !loadingRun ? (
            <div className="mx-auto my-6 max-w-5xl space-y-10">
              <div className="mx-auto max-w-2xl rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center sm:p-12">
                <FlaskConical
                  size={36}
                  className="mx-auto text-[var(--accent)]"
                  aria-hidden="true"
                />
                <h1 className="mt-4 text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                  FrictionLens
                </h1>
                <p className="mx-auto mt-2.5 max-w-md text-sm leading-relaxed text-[var(--text-secondary)]">
                  See your website through real customers&apos; eyes, uncover
                  where visitors get stuck, and get clear A/B test ideas.
                </p>
                <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setNewAuditOpen(true)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[var(--accent)] px-6 py-2.5 text-sm font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-hover)] cursor-pointer"
                  >
                    <Plus size={16} aria-hidden="true" />
                    New Audit
                  </button>
                  {runs.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        if (window.matchMedia("(min-width: 1024px)").matches) {
                          setSidebarOpen(true);
                        } else {
                          setMobileDrawerOpen(true);
                        }
                      }}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-5 py-2.5 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <History size={16} aria-hidden="true" />
                      View Past Audits ({runs.length})
                    </button>
                  )}
                </div>
              </div>

              {/* High-Level Plain-English Flow Diagram */}
              <section aria-labelledby="how-it-works-heading" className="space-y-4">
                <div className="text-center">
                  <h2
                    id="how-it-works-heading"
                    className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]"
                  >
                    How It Works
                  </h2>
                </div>

                <ol
                  aria-label="How FrictionLens works"
                  className="flex flex-col items-stretch gap-3 md:flex-row md:items-center"
                >
                  {[
                    {
                      step: "01",
                      title: "Share Your Site",
                      desc: "Enter any website link and optional business goals.",
                      icon: Globe,
                    },
                    {
                      step: "02",
                      title: "Build Visitor Profiles",
                      desc: "Creates diverse customer types with realistic tasks.",
                      icon: Users,
                    },
                    {
                      step: "03",
                      title: "Test Real Journeys",
                      desc: "Each visitor browses your site and notes friction.",
                      icon: Compass,
                    },
                    {
                      step: "04",
                      title: "Get A/B Test Ideas",
                      desc: "Review a clear UX score, pain points, and experiments.",
                      icon: Sparkles,
                    },
                  ].map((item, idx, arr) => {
                    const Icon = item.icon;
                    return (
                      <li
                        key={item.step}
                        className="flex flex-1 flex-col items-center md:flex-row"
                      >
                        <div className="w-full flex-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-left">
                          <div className="flex items-center justify-between">
                            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
                              <Icon size={18} aria-hidden="true" />
                            </div>
                            <span className="font-mono text-xs font-semibold text-[var(--text-muted)]">
                              {item.step}
                            </span>
                          </div>
                          <h3 className="mt-3.5 text-sm font-semibold text-[var(--text-primary)]">
                            {item.title}
                          </h3>
                          <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                            {item.desc}
                          </p>
                        </div>

                        {idx < arr.length - 1 && (
                          <div
                            aria-hidden="true"
                            className="flex shrink-0 items-center justify-center py-1 text-[var(--text-muted)] md:px-2 md:py-0"
                          >
                            <ArrowRight
                              size={16}
                              className="hidden md:block"
                            />
                            <ArrowDown
                              size={16}
                              className="block md:hidden"
                            />
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </section>
            </div>
          ) : detail ? (
            <>
              {/* Clean Unified Overview Header */}
              <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                <div className="flex flex-wrap items-start justify-between gap-4 p-6">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      {statusPill(detail.summary.status)}
                      <span className="font-mono text-xs text-[var(--text-muted)]">
                        {detail.summary.runId}
                      </span>
                    </div>
                    <h1 className="mt-1.5 break-all text-xl font-bold tracking-tight text-[var(--text-primary)] sm:text-2xl">
                      {detail.summary.targetUrl}
                    </h1>
                    {detail.personas?.site_summary && (
                      <p className="mt-1.5 max-w-3xl text-sm text-[var(--text-secondary)]">
                        {detail.personas.site_summary}
                      </p>
                    )}
                  </div>

                  {detail.summary.targetUrl.startsWith("http") && (
                    <a
                      href={detail.summary.targetUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                    >
                      Open Site
                      <ExternalLink size={13} aria-hidden="true" />
                    </a>
                  )}
                </div>

                {/* Minimalist 4-Metric Hairline Strip */}
                <div className="grid grid-cols-2 divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                  <div className="flex items-center gap-3.5 px-6 py-4">
                    <ScoreRing score={detail.report?.overall_ux_score ?? 0} />
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        UX Score
                      </div>
                      <div className="text-xs text-[var(--text-secondary)]">
                        out of 10
                      </div>
                    </div>
                  </div>

                  <div className="px-6 py-4">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Goals Achieved
                    </div>
                    <div className="mt-1 text-2xl font-bold text-[var(--text-primary)]">
                      {achievedCount}
                      <span className="text-sm font-normal text-[var(--text-muted)]">
                        {" "}
                        / {totalPersonasCount}
                      </span>
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">
                      personas succeeded
                    </div>
                  </div>

                  <div className="px-6 py-4">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Pain Points
                    </div>
                    <div className="mt-1 text-2xl font-bold text-[var(--text-primary)]">
                      {totalPainPoints}
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">
                      {severityCounts.critical + severityCounts.high} critical/high
                    </div>
                  </div>

                  <div className="px-6 py-4">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      A/B Hypotheses
                    </div>
                    <div className="mt-1 text-2xl font-bold text-[var(--text-primary)]">
                      {detail.report?.ab_test_suggestions.length ?? 0}
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">
                      ready to test
                    </div>
                  </div>
                </div>
              </section>

              {/* Main Tabbed Workspace */}
              <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
                <div
                  role="tablist"
                  aria-label="Audit analysis views"
                  className="mb-6"
                >
                  {TABS.map((tab, idx) => {
                    const selected = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        ref={(el) => {
                          tabRefs.current[tab.id] = el;
                        }}
                        id={`tab-${tab.id}`}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        tabIndex={selected ? 0 : -1}
                        onClick={() => setActiveTab(tab.id)}
                        onKeyDown={(e) => handleTabKeyDown(e, idx)}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                <div
                  role="tabpanel"
                  aria-labelledby="tab-overview"
                  hidden={activeTab !== "overview"}
                  tabIndex={activeTab === "overview" ? 0 : undefined}
                >
                  {detail.report ? (
                    <div className="space-y-8">
                      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                        <div className="lg:col-span-7">
                          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                            Executive Summary
                          </h2>
                          <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                            {detail.report.executive_summary}
                          </p>
                        </div>

                        <div className="lg:col-span-5">
                          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                            Key Learnings
                          </h2>
                          <ul className="mt-2 space-y-2 text-sm text-[var(--text-secondary)]">
                            {detail.report.key_learnings.map((item, i) => (
                              <li key={i} className="flex gap-2.5">
                                <span className="font-mono text-xs font-bold text-[var(--accent)]">
                                  0{i + 1}
                                </span>
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>

                      <div>
                        <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-[var(--text-muted)]">
                          Prioritized A/B Test Suggestions
                        </h2>
                        <AbTestTableAndModal
                          suggestions={detail.report.ab_test_suggestions}
                        />
                      </div>
                    </div>
                  ) : (
                    <p className="py-8 text-center text-sm text-[var(--text-muted)]">
                      Consolidated report is not yet available for this run.
                    </p>
                  )}
                </div>

                <div
                  role="tabpanel"
                  aria-labelledby="tab-personas"
                  hidden={activeTab !== "personas"}
                  tabIndex={activeTab === "personas" ? 0 : undefined}
                >
                  <PersonaExplorer
                    personas={detail.personas?.personas ?? []}
                    outcomes={detail.report?.persona_outcomes ?? []}
                    feedbackFiles={detail.feedbackFiles}
                  />
                </div>

                <div
                  role="tabpanel"
                  aria-labelledby="tab-pain-points"
                  hidden={activeTab !== "pain-points"}
                  tabIndex={activeTab === "pain-points" ? 0 : undefined}
                >
                  <PainPointsExplorer
                    recurring={detail.report?.recurring_pain_points ?? []}
                    outcomes={detail.report?.persona_outcomes ?? []}
                  />
                </div>

                <div
                  role="tabpanel"
                  aria-labelledby="tab-artifacts"
                  hidden={activeTab !== "artifacts"}
                  tabIndex={activeTab === "artifacts" ? 0 : undefined}
                >
                  <RawArtifactsView detail={detail} />
                </div>
              </section>
            </>
          ) : null}
        </main>
      </div>

      {/* Mobile Audit History Modal Drawer */}
      <dialog
        ref={mobileDrawerRef}
        aria-labelledby={mobileDrawerTitleId}
        onClose={() => setMobileDrawerOpen(false)}
        className="app-dialog m-0 h-dvh max-h-none max-w-[20rem] rounded-none border-r border-[var(--border-strong)]"
        {...({ closedby: "any" } as Record<string, string>)}
      >
        <div className="flex h-full flex-col bg-[var(--bg-surface)]">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
            <h2
              id={mobileDrawerTitleId}
              className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]"
            >
              Audit History ({runs.length})
            </h2>
            <button
              type="button"
              autoFocus
              onClick={() => setMobileDrawerOpen(false)}
              aria-label="Close audit history drawer"
              className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <nav
            aria-label="Mobile audit runs"
            className="flex-1 overflow-y-auto p-3"
          >
            {renderRunList()}
          </nav>
        </div>
      </dialog>

      <NewAuditDialog
        open={newAuditOpen}
        onClose={() => setNewAuditOpen(false)}
        onStarted={(runId) => {
          setSelectedRunId(runId);
          setActiveTab("overview");
          void refreshRunsList();
          void loadRunDetail(runId);
        }}
      />

      <dialog
        ref={deleteDialogRef}
        className="app-dialog max-w-md"
        aria-labelledby={deleteTitleId}
        onClose={() => setDeleteTarget(null)}
        {...({ closedby: "any" } as Record<string, string>)}
      >
        {deleteTarget && (
          <div className="p-6">
            <h2
              id={deleteTitleId}
              className="text-lg font-bold text-[var(--text-primary)]"
            >
              Delete audit run?
            </h2>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">
              This will permanently remove{" "}
              <code className="font-mono text-xs">{deleteTarget.runId}</code>{" "}
              ({deleteTarget.targetUrl}) from disk.
            </p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                autoFocus
                onClick={() => setDeleteTarget(null)}
                className="min-h-[40px] rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void confirmDelete()}
                className="min-h-[40px] rounded-lg bg-[var(--danger)] px-4 py-2 text-sm font-semibold text-white hover:opacity-90 cursor-pointer"
              >
                Delete Run
              </button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
