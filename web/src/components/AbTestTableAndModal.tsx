"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Check, Copy, FlaskConical, X } from "lucide-react";
import type { ABTestSuggestion } from "@/lib/types";

interface AbTestTableAndModalProps {
  suggestions: ABTestSuggestion[];
}

type SortKey = "priority_score" | "test_id" | "title" | "target_flow_or_page";
type SortDir = "ascending" | "descending";

const collator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});

function priorityBadgeStyle(score: number): string {
  if (score >= 8) {
    return "bg-[var(--danger-soft)] text-[var(--danger)]";
  }
  if (score >= 6) {
    return "bg-[var(--warning-soft)] text-[var(--warning)]";
  }
  return "bg-[var(--accent-soft)] text-[var(--accent)]";
}

export function AbTestTableAndModal({ suggestions }: AbTestTableAndModalProps) {
  const [sortKey, setSortKey] = useState<SortKey>("priority_score");
  const [sortDir, setSortDir] = useState<SortDir>("descending");
  const [query, setQuery] = useState("");
  const [minPriority, setMinPriority] = useState<number>(1);
  const [selectedTest, setSelectedTest] = useState<ABTestSuggestion | null>(
    null
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [liveStatus, setLiveStatus] = useState("");

  const detailDialogRef = useRef<HTMLDialogElement>(null);
  const captionId = useId();
  const detailTitleId = useId();

  useEffect(() => {
    const dialog = detailDialogRef.current;
    if (!dialog) return;
    if (selectedTest && !dialog.open) {
      dialog.showModal();
    } else if (!selectedTest && dialog.open) {
      dialog.close();
    }
  }, [selectedTest]);

  // Light-dismiss fallback for browsers without native `closedby="any"`
  useEffect(() => {
    const dialog = detailDialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dialog.close();
    };
    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, []);

  const filteredAndSorted = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = suggestions.filter((item) => {
      if (item.priority_score < minPriority) return false;
      if (!q) return true;
      return (
        item.test_id.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.target_flow_or_page.toLowerCase().includes(q) ||
        item.hypothesis.toLowerCase().includes(q) ||
        item.impacted_persona_ids.some((p) => p.toLowerCase().includes(q))
      );
    });

    const factor = sortDir === "ascending" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (sortKey === "priority_score") {
        return factor * (a.priority_score - b.priority_score);
      }
      return factor * collator.compare(a[sortKey], b[sortKey]);
    });
  }, [suggestions, query, minPriority, sortKey, sortDir]);

  const handleSort = (key: SortKey, label: string) => {
    const nextDir: SortDir =
      sortKey === key
        ? sortDir === "ascending"
          ? "descending"
          : "ascending"
        : key === "priority_score"
          ? "descending"
          : "ascending";
    setSortKey(key);
    setSortDir(nextDir);
    setLiveStatus(
      `Sorted by ${label}, ${nextDir}, ${filteredAndSorted.length} experiments`
    );
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) {
      return <ArrowUpDown size={13} aria-hidden="true" className="opacity-45" />;
    }
    return sortDir === "ascending" ? (
      <ArrowUp size={13} aria-hidden="true" />
    ) : (
      <ArrowDown size={13} aria-hidden="true" />
    );
  };

  const copyExperimentMarkdown = async (test: ABTestSuggestion) => {
    const md = [
      `### ${test.test_id}: ${test.title} (Priority ${test.priority_score}/10)`,
      `- **Target Flow:** ${test.target_flow_or_page}`,
      `- **Problem:** ${test.problem_statement}`,
      `- **Hypothesis:** ${test.hypothesis}`,
      `- **Control (A):** ${test.control_variant}`,
      `- **Treatment (B):** ${test.treatment_variant}`,
      `- **Primary Metric:** ${test.primary_metric}`,
      `- **Secondary Metrics:** ${test.secondary_metrics.join(", ") || "None"}`,
      `- **Impacted Personas:** ${test.impacted_persona_ids.join(", ") || "All"}`,
    ].join("\n");
    await navigator.clipboard.writeText(md);
    setCopiedId(test.test_id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <search className="flex flex-1 flex-wrap items-center gap-3">
          <div className="min-w-[220px] flex-1">
            <label htmlFor="ab-search" className="visually-hidden">
              Filter experiments
            </label>
            <input
              id="ab-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter experiments by title, flow, or persona..."
              className="w-full min-h-[38px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-sm text-[var(--text-primary)]"
            />
          </div>

          <div>
            <label htmlFor="ab-priority-filter" className="visually-hidden">
              Minimum priority
            </label>
            <select
              id="ab-priority-filter"
              value={minPriority}
              onChange={(e) => setMinPriority(Number(e.target.value))}
              className="min-h-[38px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-sm text-[var(--text-primary)]"
            >
              <option value={1}>All priorities</option>
              <option value={6}>Priority 6+</option>
              <option value={8}>High impact (8+)</option>
            </select>
          </div>
        </search>

        <p className="text-xs text-[var(--text-muted)]">
          {filteredAndSorted.length} of {suggestions.length} experiments
        </p>
      </div>

      <div role="status" className="visually-hidden">
        {liveStatus}
      </div>

      <div
        tabIndex={0}
        role="region"
        aria-labelledby={captionId}
        className="table-scroll-region"
      >
        <table className="ab-table">
          <caption id={captionId} className="visually-hidden">
            Prioritized A/B test experiments generated from persona browsing sessions
          </caption>
          <thead>
            <tr>
              <th
                scope="col"
                aria-sort={sortKey === "priority_score" ? sortDir : undefined}
              >
                <button
                  type="button"
                  aria-description="Sortable"
                  onClick={() => handleSort("priority_score", "Priority")}
                >
                  <span>Priority</span>
                  {renderSortIcon("priority_score")}
                </button>
              </th>
              <th
                scope="col"
                aria-sort={sortKey === "test_id" ? sortDir : undefined}
              >
                <button
                  type="button"
                  aria-description="Sortable"
                  onClick={() => handleSort("test_id", "ID")}
                >
                  <span>ID</span>
                  {renderSortIcon("test_id")}
                </button>
              </th>
              <th
                scope="col"
                aria-sort={sortKey === "title" ? sortDir : undefined}
              >
                <button
                  type="button"
                  aria-description="Sortable"
                  onClick={() => handleSort("title", "Experiment")}
                >
                  <span>Experiment</span>
                  {renderSortIcon("title")}
                </button>
              </th>
              <th
                scope="col"
                aria-sort={
                  sortKey === "target_flow_or_page" ? sortDir : undefined
                }
              >
                <button
                  type="button"
                  aria-description="Sortable"
                  onClick={() => handleSort("target_flow_or_page", "Target Flow")}
                >
                  <span>Target Flow</span>
                  {renderSortIcon("target_flow_or_page")}
                </button>
              </th>
              <th scope="col">Primary Metric</th>
              <th scope="col" className="text-right">Details</th>
            </tr>
          </thead>
          <tbody>
            {filteredAndSorted.map((test) => (
              <tr key={test.test_id}>
                <td>
                  <span
                    className={`inline-flex items-center rounded-md px-2 py-0.5 font-mono text-xs font-semibold ${priorityBadgeStyle(
                      test.priority_score
                    )}`}
                  >
                    {test.priority_score}/10
                  </span>
                </td>
                <th scope="row" className="font-mono text-xs font-semibold text-[var(--text-muted)]">
                  {test.test_id}
                </th>
                <td>
                  <div className="font-medium text-[var(--text-primary)]">
                    {test.title}
                  </div>
                </td>
                <td className="text-sm text-[var(--text-muted)]">
                  {test.target_flow_or_page}
                </td>
                <td className="text-sm text-[var(--text-secondary)]">
                  {test.primary_metric}
                </td>
                <td className="text-right">
                  <button
                    type="button"
                    onClick={() => setSelectedTest(test)}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1 text-xs font-semibold text-[var(--accent)] hover:border-[var(--accent)]/50 hover:bg-[var(--accent-soft)] cursor-pointer"
                  >
                    <FlaskConical size={13} aria-hidden="true" />
                    Inspect
                  </button>
                </td>
              </tr>
            ))}
            {filteredAndSorted.length === 0 && (
              <tr>
                <td colSpan={6} className="py-8 text-center text-sm text-[var(--text-muted)]">
                  No experiments match your current filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <dialog
        ref={detailDialogRef}
        className="app-dialog"
        aria-labelledby={detailTitleId}
        onClose={() => setSelectedTest(null)}
        {...({ closedby: "any" } as Record<string, string>)}
      >
        {selectedTest && (
          <div>
            <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] px-6 py-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-[var(--accent)]">
                    {selectedTest.test_id}
                  </span>
                  <span
                    className={`inline-flex items-center rounded-md px-2 py-0.5 font-mono text-xs font-semibold ${priorityBadgeStyle(
                      selectedTest.priority_score
                    )}`}
                  >
                    Priority {selectedTest.priority_score}/10
                  </span>
                </div>
                <h2
                  id={detailTitleId}
                  className="mt-1 text-lg font-bold text-[var(--text-primary)]"
                >
                  {selectedTest.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTest(null)}
                aria-label="Close experiment inspector"
                className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-5 overflow-y-auto p-6">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Target Flow / Page
                </h3>
                <p className="mt-1 text-sm font-medium text-[var(--text-primary)]">
                  {selectedTest.target_flow_or_page}
                </p>
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Problem Statement
                </h3>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  {selectedTest.problem_statement}
                </p>
              </div>

              <div className="rounded-xl border border-[var(--accent)]/30 bg-[var(--accent-soft)] p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--accent)]">
                  Experiment Hypothesis
                </h3>
                <p className="mt-1 text-sm font-medium text-[var(--text-primary)]">
                  {selectedTest.hypothesis}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
                  <div className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
                    Control (Variant A)
                  </div>
                  <p className="mt-2 text-sm text-[var(--text-primary)]">
                    {selectedTest.control_variant}
                  </p>
                </div>

                <div className="rounded-xl border border-[var(--success)]/35 bg-[var(--success-soft)] p-4">
                  <div className="text-xs font-bold uppercase tracking-wide text-[var(--success)]">
                    Treatment (Variant B)
                  </div>
                  <p className="mt-2 text-sm text-[var(--text-primary)]">
                    {selectedTest.treatment_variant}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Primary Metric
                  </h3>
                  <p className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
                    {selectedTest.primary_metric}
                  </p>
                </div>
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Secondary &amp; Guardrail Metrics
                  </h3>
                  <ul className="mt-1 list-disc pl-4 text-sm text-[var(--text-secondary)]">
                    {selectedTest.secondary_metrics.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {selectedTest.impacted_persona_ids.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Impacted Personas
                  </h3>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {selectedTest.impacted_persona_ids.map((pid) => (
                      <span
                        key={pid}
                        className="rounded bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-xs text-[var(--text-secondary)]"
                      >
                        {pid}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-4">
                <button
                  type="button"
                  onClick={() => copyExperimentMarkdown(selectedTest)}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  {copiedId === selectedTest.test_id ? (
                    <>
                      <Check size={16} className="text-[var(--success)]" aria-hidden="true" />
                      Copied Markdown
                    </>
                  ) : (
                    <>
                      <Copy size={16} aria-hidden="true" />
                      Copy Experiment Spec
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedTest(null)}
                  autoFocus
                  className="min-h-[40px] rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-hover)] cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
