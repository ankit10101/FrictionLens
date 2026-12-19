"""Command-line interface for running the AB Test Multi-Agent pipeline."""

from __future__ import annotations

import argparse
import asyncio
import sys

from .core.config import load_settings
from .pipeline.orchestrator import run_ab_test_pipeline


def build_parser() -> argparse.ArgumentParser:
    """Create the CLI argument parser."""
    parser = argparse.ArgumentParser(
        prog="ab-test-agents",
        description=(
            "Generate user personas, browse a target website via Azure Playwright Workspaces MCP, "
            "and produce consolidated learnings and A/B test suggestions."
        ),
    )
    parser.add_argument(
        "--url",
        required=True,
        help="Target website URL for personas to visit and evaluate.",
    )
    parser.add_argument(
        "--personas",
        type=int,
        default=None,
        help="Number of user personas to generate (defaults to AB_DEFAULT_NUM_PERSONAS).",
    )
    parser.add_argument(
        "--context",
        default=None,
        help="Optional product/business context or conversion focus.",
    )
    parser.add_argument(
        "--concurrency",
        type=int,
        default=None,
        help="Maximum parallel Playwright MCP sessions (defaults to AB_MAX_CONCURRENCY).",
    )
    parser.add_argument(
        "--no-prescan",
        action="store_true",
        help="Skip the Stage 1 landing-page Playwright snapshot before generating personas.",
    )
    parser.add_argument(
        "--run-id",
        default=None,
        help="Optional run identifier folder name under AB_RUNS_ROOT.",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    """CLI entry point."""
    parser = build_parser()
    args = parser.parse_args(argv)

    try:
        target_url = args.url.strip()
        if "://" not in target_url:
            target_url = f"https://{target_url}"
        settings = load_settings()
        result = asyncio.run(
            run_ab_test_pipeline(
                target_url=target_url,
                settings=settings,
                num_personas=args.personas,
                site_context=args.context,
                max_concurrency=args.concurrency,
                prescan_landing_page=not args.no_prescan,
                run_id=args.run_id,
            )
        )
    except Exception as exc:  # noqa: BLE001
        print(f"Error: {exc}", file=sys.stderr)
        return 1

    print(f"Run completed: {result.run_id}")
    print(f"Output directory: {result.run_dir}")
    print(f"Personas generated: {len(result.personas.personas)}")
    print(f"Overall UX score: {result.report.overall_ux_score:.1f}/10.0")
    print(f"A/B test suggestions: {len(result.report.ab_test_suggestions)}")
    print(f"Consolidated report: {result.run_dir / 'reports' / 'consolidated_ab_report.md'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
