"use client";

import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  FileText,
  Footprints,
  Monitor,
  Quote,
  Smartphone,
  Sparkles,
  Tag,
  Target,
  User,
  XCircle,
} from "lucide-react";
import type {
  FeedbackFile,
  PainSeverity,
  PersonaSessionResult,
  TechLiteracy,
  UserPersona,
} from "@/lib/types";

interface PersonaExplorerProps {
  personas: UserPersona[];
  outcomes: PersonaSessionResult[];
  feedbackFiles: FeedbackFile[];
}

const CARD_THEMES = [
  {
    gradient: "from-fuchsia-600 via-pink-600 to-rose-500",
    accentText: "text-fuchsia-400",
    accentBar: "bg-fuchsia-500",
    dotFill: "bg-fuchsia-400",
  },
  {
    gradient: "from-indigo-600 via-blue-600 to-cyan-500",
    accentText: "text-sky-400",
    accentBar: "bg-sky-500",
    dotFill: "bg-sky-400",
  },
  {
    gradient: "from-emerald-600 via-teal-600 to-cyan-600",
    accentText: "text-emerald-400",
    accentBar: "bg-emerald-500",
    dotFill: "bg-emerald-400",
  },
  {
    gradient: "from-amber-500 via-orange-600 to-rose-500",
    accentText: "text-amber-400",
    accentBar: "bg-amber-500",
    dotFill: "bg-amber-400",
  },
];

function techScore(level: TechLiteracy): number {
  if (level === "high") return 5;
  if (level === "medium") return 3;
  return 2;
}

function severityDot(severity: PainSeverity): string {
  switch (severity) {
    case "critical":
      return "bg-[var(--danger)]";
    case "high":
      return "bg-[var(--warning)]";
    case "medium":
      return "bg-[var(--accent)]";
    default:
      return "bg-[var(--text-muted)]";
  }
}

function DotMeter({
  label,
  filled,
  total = 5,
  fillClass,
}: {
  label: string;
  filled: number;
  total?: number;
  fillClass: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 text-xs">
      <span className="text-[var(--text-secondary)]">{label}</span>
      <div
        className="flex items-center gap-1.5"
        role="img"
        aria-label={`${label}: ${filled} out of ${total}`}
      >
        {Array.from({ length: total }).map((_, i) => (
          <span
            key={i}
            className={`h-2 w-2 rounded-full ${
              i < filled ? fillClass : "bg-[var(--border-strong)]"
            }`}
          />
        ))}
      </div>
    </div>
  );
}

function PersonaAvatar({
  name,
  index,
}: {
  name: string;
  index: number;
}) {
  const initials = name
    .split(/\s+/)
    .filter((w) => /^[A-Za-z]/.test(w))
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");

  const glasses = index % 2 === 0;

  return (
    <div className="relative mx-auto flex h-40 w-40 items-center justify-center">
      <svg
        viewBox="0 0 180 180"
        className="h-full w-full drop-shadow-xl"
        aria-hidden="true"
      >
        <circle cx="90" cy="90" r="82" fill="rgba(255,255,255,0.14)" />
        <path
          d="M32 162 C36 128, 60 118, 90 118 C120 118, 144 128, 148 162 Z"
          fill="rgba(255,255,255,0.9)"
        />
        <rect
          x="77"
          y="102"
          width="26"
          height="24"
          rx="10"
          fill="rgba(255,255,255,0.82)"
        />
        <circle cx="90" cy="74" r="34" fill="rgba(255,255,255,0.95)" />
        <path
          d="M54 70 C54 42, 74 30, 92 32 C114 32, 128 48, 126 70 C118 56, 102 50, 90 50 C76 50, 64 56, 54 70 Z"
          fill="rgba(15,23,42,0.75)"
        />
        {glasses ? (
          <g stroke="rgba(15,23,42,0.8)" strokeWidth="2.5" fill="none">
            <rect x="66" y="68" width="18" height="13" rx="4" />
            <rect x="96" y="68" width="18" height="13" rx="4" />
            <line x1="84" y1="74" x2="96" y2="74" />
          </g>
        ) : (
          <g fill="rgba(15,23,42,0.8)">
            <circle cx="76" cy="74" r="3" />
            <circle cx="104" cy="74" r="3" />
          </g>
        )}
        <path
          d="M78 88 Q90 97 102 88"
          stroke="rgba(15,23,42,0.75)"
          strokeWidth="2.8"
          strokeLinecap="round"
          fill="none"
        />
      </svg>
      <span className="sr-only">{initials || "Persona"}</span>
    </div>
  );
}

export function PersonaExplorer({
  personas,
  outcomes,
  feedbackFiles,
}: PersonaExplorerProps) {
  const [selectedId, setSelectedId] = useState<string>(
    personas[0]?.id ?? feedbackFiles[0]?.personaId ?? ""
  );
  const [showFullLog, setShowFullLog] = useState(false);

  if (personas.length === 0) {
    return (
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-8 text-center text-sm text-[var(--text-muted)]">
        No personas generated for this run yet.
      </div>
    );
  }

  const currentIdx = Math.max(
    0,
    personas.findIndex((p) => p.id === selectedId)
  );
  const selectedPersona = personas[currentIdx] ?? personas[0];
  const selectedOutcome = outcomes.find(
    (o) => o.persona_id === selectedPersona.id
  );
  const selectedFeedback = feedbackFiles.find(
    (f) => f.personaId === selectedPersona.id
  );
  const theme = CARD_THEMES[currentIdx % CARD_THEMES.length];

  const techVal = techScore(selectedPersona.tech_literacy);
  const painCount = selectedOutcome?.pain_points.length ?? 0;
  const frictionMeter = Math.min(5, Math.max(1, painCount));
  const stepMeter = selectedOutcome
    ? Math.min(5, Math.max(1, Math.ceil(selectedOutcome.steps_taken / 3)))
    : 1;

  const goPrev = () => {
    const prevIdx = (currentIdx - 1 + personas.length) % personas.length;
    setSelectedId(personas[prevIdx].id);
  };

  const goNext = () => {
    const nextIdx = (currentIdx + 1) % personas.length;
    setSelectedId(personas[nextIdx].id);
  };

  return (
    <div className="space-y-5">
      {/* Clean Persona Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Select persona profile"
        >
          {personas.map((persona, idx) => {
            const outcome = outcomes.find((o) => o.persona_id === persona.id);
            const active = persona.id === selectedPersona.id;
            const pTheme = CARD_THEMES[idx % CARD_THEMES.length];
            return (
              <button
                key={persona.id}
                type="button"
                onClick={() => setSelectedId(persona.id)}
                aria-pressed={active}
                className={`inline-flex min-h-[36px] items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                  active
                    ? "bg-[var(--bg-muted)] text-[var(--text-primary)] font-semibold"
                    : "bg-transparent text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${pTheme.accentBar}`}
                  aria-hidden="true"
                />
                <span>{persona.name}</span>
                {outcome && (
                  <span
                    className={
                      outcome.goal_achieved
                        ? "text-[var(--success)]"
                        : "text-[var(--danger)]"
                    }
                    aria-label={
                      outcome.goal_achieved ? "Goal achieved" : "Blocked"
                    }
                  >
                    {outcome.goal_achieved ? (
                      <CheckCircle2 size={12} aria-hidden="true" />
                    ) : (
                      <XCircle size={12} aria-hidden="true" />
                    )}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous persona"
            className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <ChevronLeft size={16} aria-hidden="true" />
          </button>
          <span className="px-1.5 font-mono text-xs text-[var(--text-muted)]">
            {currentIdx + 1}/{personas.length}
          </span>
          <button
            type="button"
            onClick={goNext}
            aria-label="Next persona"
            className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Editorial Split Persona Card */}
      <article className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left Hero Portrait + Objective Quote Panel */}
          <div
            className={`relative flex flex-col justify-between bg-gradient-to-br ${theme.gradient} p-6 text-white lg:col-span-4`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-black/25 px-3 py-1 text-xs font-medium backdrop-blur-sm">
                {selectedPersona.device_context === "mobile" ? (
                  <Smartphone size={12} aria-hidden="true" />
                ) : (
                  <Monitor size={12} aria-hidden="true" />
                )}
                {selectedPersona.device_context}
              </span>

              {selectedOutcome && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold backdrop-blur-sm ${
                    selectedOutcome.goal_achieved
                      ? "bg-emerald-950/60 text-emerald-200"
                      : "bg-rose-950/65 text-rose-200"
                  }`}
                >
                  {selectedOutcome.goal_achieved ? (
                    <CheckCircle2 size={12} aria-hidden="true" />
                  ) : (
                    <XCircle size={12} aria-hidden="true" />
                  )}
                  {selectedOutcome.goal_achieved
                    ? "Goal Achieved"
                    : "Goal Blocked"}
                </span>
              )}
            </div>

            <div className="my-6">
              <PersonaAvatar name={selectedPersona.name} index={currentIdx} />
            </div>

            <div className="rounded-xl bg-black/55 p-4 backdrop-blur-md">
              <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/75">
                <Quote size={11} aria-hidden="true" />
                Objective
              </div>
              <p className="text-sm font-medium leading-snug text-white">
                &ldquo;{selectedPersona.objective}&rdquo;
              </p>
            </div>
          </div>

          {/* Right Airy 2-Column Editorial Profile (borderless sections) */}
          <div className="grid grid-cols-1 gap-x-10 gap-y-7 p-6 sm:p-8 md:grid-cols-2 lg:col-span-8">
            {/* Top-Left: Identity & Quick Facts */}
            <div className="space-y-3">
              <div>
                <h3 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
                  {selectedPersona.name}
                </h3>
                <p className={`mt-0.5 text-sm font-medium ${theme.accentText}`}>
                  {selectedPersona.segment_label}
                </p>
              </div>

              <dl className="space-y-1.5 text-xs text-[var(--text-muted)]">
                <div className="flex items-center gap-2">
                  <Tag size={13} className={theme.accentText} aria-hidden="true" />
                  <dt className="sr-only">Persona ID</dt>
                  <dd className="font-mono">{selectedPersona.id}</dd>
                </div>
                <div className="flex items-center gap-2">
                  <User size={13} className={theme.accentText} aria-hidden="true" />
                  <dt className="sr-only">Tech Literacy</dt>
                  <dd className="capitalize">
                    Tech literacy: <strong className="text-[var(--text-secondary)]">{selectedPersona.tech_literacy}</strong>
                  </dd>
                </div>
                {selectedOutcome && (
                  <div className="flex items-center gap-2">
                    <Footprints size={13} className={theme.accentText} aria-hidden="true" />
                    <dt className="sr-only">Steps Taken</dt>
                    <dd>
                      <strong className="text-[var(--text-secondary)]">
                        {selectedOutcome.steps_taken}
                      </strong>{" "}
                      steps ·{" "}
                      <strong className="text-[var(--text-secondary)]">
                        {painCount}
                      </strong>{" "}
                      pain points
                    </dd>
                  </div>
                )}
              </dl>
            </div>

            {/* Top-Right: Tech & Session Meters */}
            <div className="space-y-3">
              <div>
                <h4 className={`text-sm font-bold ${theme.accentText}`}>
                  Tech &amp; Session
                </h4>
                <div className={`mt-1 h-0.5 w-7 ${theme.accentBar}`} />
              </div>

              <div className="space-y-2 pt-0.5">
                <DotMeter
                  label="Tech Literacy"
                  filled={techVal}
                  fillClass={theme.dotFill}
                />
                <DotMeter
                  label="Exploration Depth"
                  filled={stepMeter}
                  fillClass={theme.dotFill}
                />
                <DotMeter
                  label="Friction Level"
                  filled={frictionMeter}
                  fillClass={theme.dotFill}
                />
                <DotMeter
                  label="Goal Completion"
                  filled={selectedOutcome?.goal_achieved ? 5 : 1}
                  fillClass={
                    selectedOutcome?.goal_achieved
                      ? "bg-[var(--success)]"
                      : "bg-[var(--danger)]"
                  }
                />
              </div>
            </div>

            {/* Middle-Left: Bio & Journey */}
            <div className="space-y-2.5">
              <div>
                <h4 className={`text-sm font-bold ${theme.accentText}`}>
                  Bio &amp; Journey
                </h4>
                <div className={`mt-1 h-0.5 w-7 ${theme.accentBar}`} />
              </div>
              <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                {selectedPersona.demographics}
              </p>
              {selectedOutcome && (
                <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                  <strong className="text-[var(--text-secondary)]">Outcome:</strong>{" "}
                  {selectedOutcome.journey_summary}
                </p>
              )}
            </div>

            {/* Middle-Right: Success Criteria & Positive Highlights */}
            <div className="space-y-2.5">
              <div>
                <h4 className={`text-sm font-bold ${theme.accentText}`}>
                  Success Criteria &amp; Wins
                </h4>
                <div className={`mt-1 h-0.5 w-7 ${theme.accentBar}`} />
              </div>
              <p className="flex items-start gap-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                <Target
                  size={14}
                  className={`mt-1 shrink-0 ${theme.accentText}`}
                  aria-hidden="true"
                />
                <span>{selectedPersona.success_criteria}</span>
              </p>
              {selectedOutcome && selectedOutcome.positive_highlights.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {selectedOutcome.positive_highlights.map((h) => (
                    <span
                      key={h}
                      className="inline-flex items-center gap-1 rounded-md bg-[var(--success-soft)] px-2 py-0.5 text-xs text-[var(--success)]"
                    >
                      <Sparkles size={11} aria-hidden="true" />
                      {h}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Bottom-Left: Expected Barriers / Needs */}
            <div className="space-y-2.5">
              <div>
                <h4 className={`text-sm font-bold ${theme.accentText}`}>
                  Wants &amp; Barriers
                </h4>
                <div className={`mt-1 h-0.5 w-7 ${theme.accentBar}`} />
              </div>
              {selectedPersona.potential_barriers.length > 0 ? (
                <ul className="space-y-1.5 text-sm text-[var(--text-secondary)]">
                  {selectedPersona.potential_barriers.map((barrier, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span
                        className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${theme.accentBar}`}
                        aria-hidden="true"
                      />
                      <span>{barrier}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-[var(--text-muted)]">
                  No pre-defined barriers listed.
                </p>
              )}
            </div>

            {/* Bottom-Right: Observed Frustrations / Pain Points */}
            <div className="space-y-2.5">
              <div>
                <h4 className={`text-sm font-bold ${theme.accentText}`}>
                  Frustrations ({painCount})
                </h4>
                <div className={`mt-1 h-0.5 w-7 ${theme.accentBar}`} />
              </div>

              {selectedOutcome && selectedOutcome.pain_points.length > 0 ? (
                <ul className="space-y-3">
                  {selectedOutcome.pain_points.map((pain, idx) => (
                    <li key={`${pain.title}-${idx}`} className="text-sm">
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${severityDot(
                            pain.severity
                          )}`}
                          aria-hidden="true"
                        />
                        <span className="font-semibold text-[var(--text-primary)]">
                          {pain.title}
                        </span>
                        <span className="font-mono text-[11px] uppercase text-[var(--text-muted)]">
                          {pain.severity}
                        </span>
                      </div>
                      <p className="mt-0.5 pl-4 text-xs leading-relaxed text-[var(--text-secondary)]">
                        {pain.description}{" "}
                        <span className="text-[var(--text-muted)]">
                          ({pain.evidence})
                        </span>
                        {pain.page_url.startsWith("http") && (
                          <>
                            {" "}
                            <a
                              href={pain.page_url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-0.5 text-[var(--accent)] hover:underline"
                            >
                              link
                              <ExternalLink size={10} aria-hidden="true" />
                            </a>
                          </>
                        )}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-[var(--text-muted)]">
                  No structured pain points recorded.
                </p>
              )}
            </div>
          </div>
        </div>
      </article>

      {/* Collapsible Full Browser Feedback Log (collapsed by default to reduce clutter) */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
        <button
          type="button"
          onClick={() => setShowFullLog((v) => !v)}
          aria-expanded={showFullLog}
          className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left cursor-pointer hover:bg-[var(--bg-subtle)] rounded-xl"
        >
          <div className="flex items-center gap-2.5">
            <FileText size={16} className="text-[var(--accent)]" aria-hidden="true" />
            <span className="text-sm font-semibold text-[var(--text-primary)]">
              Full Browser Feedback Log
            </span>
            <span className="font-mono text-xs text-[var(--text-muted)]">
              /feedback/{selectedPersona.id}.md
            </span>
          </div>
          {showFullLog ? (
            <ChevronUp size={16} className="text-[var(--text-muted)]" aria-hidden="true" />
          ) : (
            <ChevronDown size={16} className="text-[var(--text-muted)]" aria-hidden="true" />
          )}
        </button>

        {showFullLog && (
          <div className="border-t border-[var(--border-subtle)] p-5">
            {selectedFeedback ? (
              <div className="markdown-prose max-h-[480px] overflow-y-auto pr-2 text-sm">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {selectedFeedback.content}
                </ReactMarkdown>
              </div>
            ) : (
              <p className="text-sm text-[var(--text-muted)]">
                Feedback markdown file has not been written yet.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
