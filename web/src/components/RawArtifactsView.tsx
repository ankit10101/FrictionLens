"use client";

import { useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Check, Copy, Download, FileCode2, FileText } from "lucide-react";
import type { RunDetail } from "@/lib/types";

interface RawArtifactsViewProps {
  detail: RunDetail;
}

export function RawArtifactsView({ detail }: RawArtifactsViewProps) {
  const files = useMemo(() => {
    const items: Array<{ id: string; label: string; kind: "md" | "json"; content: string }> = [];
    if (detail.reportMarkdown) {
      items.push({
        id: "reports/consolidated_ab_report.md",
        label: "/reports/consolidated_ab_report.md",
        kind: "md",
        content: detail.reportMarkdown,
      });
    }
    if (detail.report) {
      items.push({
        id: "reports/consolidated_ab_report.json",
        label: "/reports/consolidated_ab_report.json",
        kind: "json",
        content: JSON.stringify(detail.report, null, 2),
      });
    }
    if (detail.personasMarkdown) {
      items.push({
        id: "personas/personas.md",
        label: "/personas/personas.md",
        kind: "md",
        content: detail.personasMarkdown,
      });
    }
    if (detail.personas) {
      items.push({
        id: "personas/personas.json",
        label: "/personas/personas.json",
        kind: "json",
        content: JSON.stringify(detail.personas, null, 2),
      });
    }
    for (const f of detail.feedbackFiles) {
      items.push({
        id: `feedback/${f.filename}`,
        label: `/feedback/${f.filename}`,
        kind: "md",
        content: f.content,
      });
    }
    return items;
  }, [detail]);

  const [selectedFileId, setSelectedFileId] = useState(files[0]?.id ?? "");
  const [renderMd, setRenderMd] = useState(true);
  const [copied, setCopied] = useState(false);

  const active = files.find((f) => f.id === selectedFileId) ?? files[0];

  const handleCopy = async () => {
    if (!active) return;
    await navigator.clipboard.writeText(active.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    if (!active) return;
    const blob = new Blob([active.content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = active.id.split("/").pop() ?? "artifact.txt";
    a.click();
    URL.revokeObjectURL(url);
  };

  if (files.length === 0) {
    return (
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-muted)]">
        No files have been written to FilesystemBackend for this run yet.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="space-y-1.5 lg:col-span-4">
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
          FilesystemBackend Artifacts
        </h3>
        {files.map((file) => {
          const isSelected = active?.id === file.id;
          return (
            <button
              key={file.id}
              type="button"
              onClick={() => setSelectedFileId(file.id)}
              aria-pressed={isSelected}
              className={`flex w-full items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left font-mono text-xs cursor-pointer ${
                isSelected
                  ? "border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--accent)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
              }`}
            >
              {file.kind === "json" ? (
                <FileCode2 size={15} aria-hidden="true" />
              ) : (
                <FileText size={15} aria-hidden="true" />
              )}
              <span className="truncate">{file.label}</span>
            </button>
          );
        })}
      </div>

      {active && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-3">
            <span className="font-mono text-xs font-semibold text-[var(--text-primary)]">
              {active.label}
            </span>
            <div className="flex items-center gap-2">
              {active.kind === "md" && (
                <button
                  type="button"
                  onClick={() => setRenderMd((v) => !v)}
                  className="min-h-[34px] rounded-md border border-[var(--border-strong)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  {renderMd ? "View Raw" : "Render Markdown"}
                </button>
              )}
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-[var(--border-strong)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                {copied ? (
                  <Check size={13} className="text-[var(--success)]" aria-hidden="true" />
                ) : (
                  <Copy size={13} aria-hidden="true" />
                )}
                {copied ? "Copied" : "Copy"}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-[var(--border-strong)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <Download size={13} aria-hidden="true" />
                Download
              </button>
            </div>
          </div>

          <div className="max-h-[600px] overflow-auto p-5">
            {active.kind === "md" && renderMd ? (
              <div className="markdown-prose text-sm">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {active.content}
                </ReactMarkdown>
              </div>
            ) : (
              <pre className="whitespace-pre-wrap font-mono text-xs text-[var(--text-secondary)]">
                {active.content}
              </pre>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
