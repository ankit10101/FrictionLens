"""Unit tests for FilesystemBackend virtual mode and least-privilege agent permissions."""

from __future__ import annotations

from pathlib import Path

import pytest
from deepagents.middleware.filesystem import _check_fs_permission

from ab_test_agents.core.permissions import (
    create_run_backend,
    persona_browser_permissions,
    persona_generator_permissions,
    report_analyst_permissions,
    sanitize_persona_id,
)


def test_sanitize_persona_id_blocks_traversal() -> None:
    assert sanitize_persona_id("../etc/passwd") == "___etc_passwd"
    assert sanitize_persona_id("busy_buyer-01") == "busy_buyer-01"
    with pytest.raises(ValueError):
        sanitize_persona_id("   ")


def test_single_filesystem_backend_virtual_mode(tmp_path: Path) -> None:
    backend = create_run_backend(tmp_path)
    assert (tmp_path / "personas").is_dir()
    assert (tmp_path / "feedback").is_dir()
    assert (tmp_path / "reports").is_dir()

    write_res = backend.write("/feedback/test_user.md", "# Notes\nClear CTA")
    assert write_res.error is None
    read_res = backend.read("/feedback/test_user.md")
    assert read_res.error is None
    assert "Clear CTA" in read_res.file_data["content"]

    with pytest.raises(ValueError, match="Path traversal not allowed"):
        backend.read("/../../secret.txt")


def test_least_privilege_permissions_stage1_stage2_stage3() -> None:
    gen_rules = persona_generator_permissions()
    assert _check_fs_permission(gen_rules, "write", "/personas/personas.md") == "allow"
    assert _check_fs_permission(gen_rules, "read", "/personas/personas.json") == "allow"
    assert _check_fs_permission(gen_rules, "write", "/feedback/a.md") == "deny"
    assert _check_fs_permission(gen_rules, "read", "/reports/consolidated_ab_report.md") == "deny"
    assert _check_fs_permission(gen_rules, "read", "/.env") == "deny"

    p1_rules = persona_browser_permissions("persona_one")
    assert _check_fs_permission(p1_rules, "write", "/feedback/persona_one.md") == "allow"
    assert _check_fs_permission(p1_rules, "read", "/feedback/persona_one.md") == "allow"
    assert _check_fs_permission(p1_rules, "read", "/feedback/persona_two.md") == "deny"
    assert _check_fs_permission(p1_rules, "write", "/feedback/persona_two.md") == "deny"
    assert _check_fs_permission(p1_rules, "read", "/personas/personas.json") == "deny"
    assert _check_fs_permission(p1_rules, "write", "/reports/consolidated_ab_report.md") == "deny"

    analyst_rules = report_analyst_permissions()
    assert _check_fs_permission(analyst_rules, "read", "/personas/personas.md") == "allow"
    assert _check_fs_permission(analyst_rules, "read", "/feedback/persona_one.md") == "allow"
    assert _check_fs_permission(analyst_rules, "write", "/feedback/persona_one.md") == "deny"
    assert _check_fs_permission(analyst_rules, "write", "/personas/personas.md") == "deny"
    assert _check_fs_permission(analyst_rules, "write", "/reports/consolidated_ab_report.md") == "allow"
    assert _check_fs_permission(analyst_rules, "read", "/.env") == "deny"
