"""Single FilesystemBackend and least-privilege FilesystemPermission builders."""

from __future__ import annotations

import re
from pathlib import Path

from deepagents import FilesystemPermission
from deepagents.backends import FilesystemBackend

_SAFE_ID_RE = re.compile(r"[^a-zA-Z0-9_-]")


def sanitize_persona_id(persona_id: str) -> str:
    """Sanitize a persona identifier for safe path construction."""
    cleaned = _SAFE_ID_RE.sub("_", persona_id.strip())
    if not cleaned:
        raise ValueError("persona_id must contain at least one alphanumeric character")
    return cleaned


def create_run_backend(run_dir: Path) -> FilesystemBackend:
    """Create the single FilesystemBackend scoped strictly to `run_dir`."""
    resolved = run_dir.resolve()
    for subdir in ("personas", "feedback", "reports"):
        (resolved / subdir).mkdir(parents=True, exist_ok=True)
    return FilesystemBackend(root_dir=resolved, virtual_mode=True)


def persona_generator_permissions() -> list[FilesystemPermission]:
    """Least-privilege rules for Stage 1: read/write ONLY under /personas/**."""
    return [
        FilesystemPermission(
            operations=["read", "write"],
            paths=["/personas/**"],
            mode="allow",
        ),
        FilesystemPermission(
            operations=["read", "write"],
            paths=["/**"],
            mode="deny",
        ),
    ]


def persona_browser_permissions(persona_id: str) -> list[FilesystemPermission]:
    """Least-privilege rules for Stage 2: read/write ONLY this persona's feedback markdown file."""
    safe_id = sanitize_persona_id(persona_id)
    feedback_path = f"/feedback/{safe_id}.md"
    return [
        FilesystemPermission(
            operations=["read", "write"],
            paths=[feedback_path],
            mode="allow",
        ),
        FilesystemPermission(
            operations=["read", "write"],
            paths=["/**"],
            mode="deny",
        ),
    ]


def report_analyst_permissions() -> list[FilesystemPermission]:
    """Least-privilege rules for Stage 3: read-only inputs (/personas/**, /feedback/**), write ONLY /reports/**."""
    return [
        FilesystemPermission(
            operations=["read"],
            paths=["/personas/**", "/feedback/**"],
            mode="allow",
        ),
        FilesystemPermission(
            operations=["read", "write"],
            paths=["/reports/**"],
            mode="allow",
        ),
        FilesystemPermission(
            operations=["read", "write"],
            paths=["/**"],
            mode="deny",
        ),
    ]
