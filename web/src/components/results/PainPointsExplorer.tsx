"use client";

import { useMemo, useState } from "react";
import { ExternalLink } from "lucide-react";
import type { PainPoint, PainSeverity, PersonaSessionResult } from "@/lib/types";

interface PainPointsExplorerProps {
  recurring: PainPoint[];
  outcomes: PersonaSessionResult[];
}

interface IndexedPain extends PainPoint {
  sources: string[];
}

function severityAccent(severity: PainSeverity): {
  border: string;
  text: string;
} {
  switch (severity) {
    case "critical":
      return {
        border: "border-l-[var(--danger)]",
        text: "text-[var(--danger)]",
      };
    case "high":
      return {
        border: "border-l-[var(--warning)]",
        text: "text-[var(--warning)]",
      };
    case "medium":
      return {
        border: "border-l-[var(--accent)]",
        text: "text-[var(--accent)]",
      };
    default:
      return {
        border: "border-l-[var(--border-strong)]",
        text: "text-[var(--text-muted)]",
      };
  }
}

export function PainPointsExplorer({
  recurring,
  outcomes,
}: PainPointsExplorerProps) {
  const [severityFilter, setSeverityFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [search, setSearch] = useState("");

  const combinedPainPoints = useMemo<IndexedPain[]>(() => {
    const map = new Map<string, IndexedPain>();
    for (const p of recurring) {
      map.set(`${p.title.toLowerCase()}::${p.category}`, {
        ...p,
        sources: ["consolidated"],
      });
    }
    for (const o of outcomes) {
      for (const p of o.pain_points) {
        const key = `${p.title.toLowerCase()}::${p.category}`;
        const existing = map.get(key);
        if (existing) {
          if (!existing.sources.includes(o.persona_id)) {
            existing.sources.push(o.persona_id);
          }
        } else {
          map.set(key, { ...p, sources: [o.persona_id] });
        }
      }
    }
    const order: Record<PainSeverity, number> = {
      critical: 0,
      high: 1,
      medium: 2,
      low: 3,
    };
    return Array.from(map.values()).sort(
      (a, b) => order[a.severity] - order[b.severity]
    );
  }, [recurring, outcomes]);

  const categories = useMemo(() => {
    return Array.from(new Set(combinedPainPoints.map((p) => p.category))).sort();
  }, [combinedPainPoints]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return combinedPainPoints.filter((p) => {
      if (severityFilter !== "all" && p.severity !== severityFilter) {
        return false;
      }
      if (categoryFilter !== "all" && p.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.evidence.toLowerCase().includes(q) ||
        p.page_url.toLowerCase().includes(q)
      );
    });
  }, [combinedPainPoints, severityFilter, categoryFilter, search]);

  return (
    <div className="space-y-5">
      <search className="flex flex-wrap items-center gap-3">
        <div className="min-w-[220px] flex-1">
          <label htmlFor="pain-search" className="visually-hidden">
            Search pain points and evidence
          </label>
          <input
            id="pain-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search pain points, evidence, or page URL..."
            className="w-full min-h-[38px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-sm text-[var(--text-primary)]"
          />
        </div>

        <div>
          <label htmlFor="pain-severity" className="visually-hidden">
            Filter by severity
          </label>
          <select
            id="pain-severity"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="min-h-[38px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-sm text-[var(--text-primary)]"
          >
            <option value="all">All severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </div>

        <div>
          <label htmlFor="pain-category" className="visually-hidden">
            Filter by category
          </label>
          <select
            id="pain-category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="min-h-[38px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-sm text-[var(--text-primary)]"
          >
            <option value="all">All categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      </search>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {filtered.map((pain, idx) => {
          const accent = severityAccent(pain.severity);
          return (
            <article
              key={`${pain.title}-${idx}`}
              className={`flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] border-l-4 ${accent.border} bg-[var(--bg-canvas)] p-5`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className={`font-semibold uppercase tracking-wide ${accent.text}`}>
                    {pain.severity}
                  </span>
                  <span className="font-mono text-[var(--text-muted)]">
                    {pain.category}
                  </span>
                </div>

                <h3 className="mt-2 text-base font-semibold text-[var(--text-primary)]">
                  {pain.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                  {pain.description}
                </p>
                <p className="mt-2.5 text-xs text-[var(--text-muted)]">
                  <strong className="text-[var(--text-secondary)]">Evidence:</strong>{" "}
                  {pain.evidence}
                </p>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 text-xs">
                <div className="flex flex-wrap gap-1.5">
                  {pain.sources
                    .filter((s) => s !== "consolidated")
                    .map((s) => (
                      <span
                        key={s}
                        className="rounded bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]"
                      >
                        {s}
                      </span>
                    ))}
                </div>
                {pain.page_url.startsWith("http") ? (
                  <a
                    href={pain.page_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 truncate max-w-[240px] text-[var(--accent)] hover:underline"
                  >
                    <span className="truncate">{pain.page_url}</span>
                    <ExternalLink size={11} aria-hidden="true" />
                  </a>
                ) : (
                  <span className="truncate max-w-[240px] text-[var(--text-muted)]">
                    {pain.page_url}
                  </span>
                )}
              </div>
            </article>
          );
        })}

        {filtered.length === 0 && (
          <div className="col-span-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-8 text-center text-sm text-[var(--text-muted)]">
            No pain points match the selected filters.
          </div>
        )}
      </div>
    </div>
  );
}
