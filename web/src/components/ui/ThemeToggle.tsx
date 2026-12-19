"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

type Scheme = "light" | "dark";

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

function resolveStoredScheme(): Scheme {
  if (typeof window === "undefined") return "dark";
  try {
    return localStorage.getItem("color-scheme") === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

export function ThemeToggle() {
  const [rendered, setRendered] = useState<Scheme>("dark");

  useIsomorphicLayoutEffect(() => {
    const scheme = resolveStoredScheme();
    const meta = document.querySelector<HTMLMetaElement>(
      'meta[name="color-scheme"]'
    );
    if (meta && meta.content !== scheme) {
      meta.content = scheme;
    }
    setRendered(scheme);
  }, []);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === "color-scheme") {
        const meta = document.querySelector<HTMLMetaElement>(
          'meta[name="color-scheme"]'
        );
        const next: Scheme = e.newValue === "light" ? "light" : "dark";
        if (meta) meta.content = next;
        setRendered(next);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const handleToggle = () => {
    const nextTarget: Scheme = rendered === "dark" ? "light" : "dark";
    const meta = document.querySelector<HTMLMetaElement>(
      'meta[name="color-scheme"]'
    );

    try {
      if (nextTarget === "dark") {
        localStorage.removeItem("color-scheme");
      } else {
        localStorage.setItem("color-scheme", "light");
      }
    } catch {
      // ignore storage failure
    }
    if (meta) meta.content = nextTarget;
    setRendered(nextTarget);
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={
        rendered === "dark" ? "Switch to light theme" : "Switch to dark theme"
      }
      className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] cursor-pointer"
    >
      {rendered === "dark" ? (
        <Sun size={15} aria-hidden="true" />
      ) : (
        <Moon size={15} aria-hidden="true" />
      )}
    </button>
  );
}
