"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Play, X } from "lucide-react";

interface NewAuditDialogProps {
  open: boolean;
  onClose: () => void;
  onStarted: (runId: string) => void;
}

export function NewAuditDialog({
  open,
  onClose,
  onStarted,
}: NewAuditDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const urlHintId = useId();
  const urlErrorId = useId();
  const contextHintId = useId();

  const [url, setUrl] = useState("");
  const [personas, setPersonas] = useState("4");
  const [concurrency, setConcurrency] = useState("2");
  const [context, setContext] = useState("");
  const [prescan, setPrescan] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      setServerError(null);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Light-dismiss fallback for browsers without native `closedby="any"`
  useEffect(() => {
    const dialog = dialogRef.current;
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

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (!form.checkValidity()) {
      const firstInvalid = form.querySelector<HTMLElement>(":invalid");
      firstInvalid?.focus();
      return;
    }

    setSubmitting(true);
    setServerError(null);
    try {
      const res = await fetch("/api/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: url.trim(),
          personas: Number(personas),
          concurrency: Number(concurrency),
          context: context.trim() || undefined,
          prescan,
        }),
      });
      const data = (await res.json()) as { runId?: string; error?: string };
      if (!res.ok || !data.runId) {
        setServerError(data.error ?? "Unable to start pipeline run.");
        setSubmitting(false);
        return;
      }
      setSubmitting(false);
      onStarted(data.runId);
      onClose();
    } catch (err) {
      setServerError(
        err instanceof Error ? err.message : "Network error while starting run."
      );
      setSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="app-dialog"
      aria-labelledby={titleId}
      onClose={onClose}
      {...({ closedby: "any" } as Record<string, string>)}
    >
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-6 py-4">
        <div>
          <h2 id={titleId} className="text-lg font-semibold text-[var(--text-primary)]">
            Start a Website UX Review
          </h2>
          <p className="text-sm text-[var(--text-secondary)]">
            Creates realistic customer profiles, simulates website visits, and suggests A/B tests.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close dialog"
          className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5 p-6">
        {serverError && (
          <div
            role="alert"
            className="rounded-lg border border-[var(--danger)] bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--danger)]"
          >
            {serverError}
          </div>
        )}

        <div>
          <label
            htmlFor="audit-target-url"
            className="block text-sm font-medium text-[var(--text-primary)]"
          >
            Target Website URL <span aria-hidden="true">*</span>
          </label>
          <span
            id={urlHintId}
            className="mt-1 block text-xs text-[var(--text-muted)]"
          >
            Enter a full URL or domain (e.g. https://example.com).
          </span>
          <input
            id="audit-target-url"
            name="url"
            type="text"
            required
            autoFocus
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="https://books.toscrape.com"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            aria-describedby={urlHintId}
            className="validated-control mt-2 w-full min-h-[44px] rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3.5 py-2 text-base text-[var(--text-primary)]"
          />
          <div id={urlErrorId} className="field-error">
            Please enter a target website URL.
          </div>
        </div>

        <fieldset className="grid grid-cols-1 gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4 sm:grid-cols-2">
          <legend className="px-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
            Visitors &amp; Speed
          </legend>

          <div>
            <label
              htmlFor="audit-personas"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              Customer Profiles
            </label>
            <select
              id="audit-personas"
              name="personas"
              value={personas}
              onChange={(e) => setPersonas(e.target.value)}
              className="mt-1.5 w-full min-h-[44px] rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
            >
              <option value="2">2 visitors (quick check)</option>
              <option value="3">3 visitors</option>
              <option value="4">4 visitors (recommended)</option>
              <option value="6">6 visitors (deep coverage)</option>
              <option value="8">8 visitors</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="audit-concurrency"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              Testing Speed
            </label>
            <select
              id="audit-concurrency"
              name="concurrency"
              value={concurrency}
              onChange={(e) => setConcurrency(e.target.value)}
              className="mt-1.5 w-full min-h-[44px] rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
            >
              <option value="1">1 visitor at a time</option>
              <option value="2">2 visitors at once (balanced)</option>
              <option value="3">3 visitors at once</option>
              <option value="4">4 visitors at once</option>
            </select>
          </div>
        </fieldset>

        <div>
          <label
            htmlFor="audit-context"
            className="block text-sm font-medium text-[var(--text-primary)]"
          >
            Business / Conversion Context (Optional)
          </label>
          <span
            id={contextHintId}
            className="mt-1 block text-xs text-[var(--text-muted)]"
          >
            Focus areas like checkout abandonment, trial signups, or mobile navigation.
          </span>
          <textarea
            id="audit-context"
            name="context"
            rows={3}
            value={context}
            onChange={(e) => setContext(e.target.value)}
            aria-describedby={contextHintId}
            placeholder="e.g. Focus on new customer onboarding and pricing discoverability."
            className="mt-2 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)]"
          />
        </div>

        <div className="flex items-center gap-3">
          <input
            id="audit-prescan"
            name="prescan"
            type="checkbox"
            checked={prescan}
            onChange={(e) => setPrescan(e.target.checked)}
            className="h-5 w-5 rounded border-[var(--border-strong)]"
          />
          <label
            htmlFor="audit-prescan"
            className="text-sm text-[var(--text-primary)]"
          >
            Preview homepage first to tailor customer profiles
          </label>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-[var(--border-subtle)] pt-4">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[var(--accent)] px-5 py-2 text-sm font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-hover)] disabled:opacity-60 cursor-pointer"
          >
            <Play size={16} aria-hidden="true" />
            {submitting ? "Starting Agents..." : "Start UX Audit"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
