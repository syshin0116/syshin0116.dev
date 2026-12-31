#!/usr/bin/env python3
"""Classify changed paths for always-reported Application CI jobs."""

from __future__ import annotations

import argparse
import re
import subprocess
import sys
from collections.abc import Iterable
from pathlib import Path

COMPONENTS = ("web", "agent", "eval", "infra")
# Narrower gates reported beside the components; each has its own predicate.
BOUNDARIES = ("runtime", "wiki", "protocol")
SHA_PATTERN = re.compile(r"^[0-9a-f]{40}$")
ALL_ZERO_SHA = "0" * 40
ROOT_AGENT_PATHS = frozenset(
    {
        ".dockerignore",
        "Dockerfile",
        "Dockerfile.dockerignore",
        "aegra.json",
        "pyproject.toml",
        "uv.lock",
    }
)
PUBLICATION_SEMANTICS_WEB_PATHS = frozenset(
    {
        "web/bun.lock",
        "web/package.json",
        "web/scripts/prebuild.ts",
    }
)
PUBLICATION_DOCKER_CONTEXT_PATHS = frozenset(
    {
        "eval/Dockerfile.publication",
        "eval/Dockerfile.publication.dockerignore",
    }
)
OPS_FOUNDATION_PATHS = frozenset(
    {
        "DECISIONS.md",
        "docs/runbooks/cloud-run-delivery.md",
        "docs/runbooks/gcp-neon-foundation.md",
        "scripts/gcp_project_readiness_contract.json",
        "scripts/ops_foundation_contract.py",
        "scripts/ops_foundation_live_toolchain.py",
        "scripts/tests/test_agent_delivery_identity.py",
        "scripts/tests/test_ops_foundation_contract.py",
        "scripts/tests/test_ops_foundation_live_toolchain.py",
        "scripts/tests/test_verify_gcp_project_readiness.py",
        "scripts/tests/test_verify_ops_foundation.py",
        "scripts/validate_agent_delivery_identity.sh",
        "scripts/verify_gcp_project_readiness.py",
        "scripts/verify_ops_foundation.sh",
    }
)
WIKI_CONTRACT_PATHS = frozenset(
    {
        "scripts/verify-wiki.py",
        "scripts/tests/test_verify_wiki.py",
    }
)
WIKI_CONTRACT_PREFIXES = (
    # Wiki pages cite source posts by repository path, so any content change can
    # break a citation.
    "content/",
    ".agents/skills/wiki-curator/",
    ".claude/skills/wiki-curator/",
)
PROTOCOL_CONTRACT_PATHS = frozenset(
    {
        "pyproject.toml",
        "uv.lock",
        "agent/pyproject.toml",
        "scripts/protocol_contract.py",
        "scripts/protocol_typescript_contract.py",
        "scripts/smoke.py",
        "scripts/verify_protocol_codegen.py",
        "scripts/verify_protocol_upstream.py",
    }
)
CHANGE_DETECTION_PATHS = frozenset(
    {
        "scripts/ci_changed_components.py",
        "scripts/tests/test_ci_changed_components.py",
    }
)


class ChangeDetectionError(RuntimeError):
    """The requested git comparison cannot be classified safely."""


def classify_paths(paths: Iterable[str]) -> dict[str, bool]:
    """Map repository-relative changed paths to affected CI components."""
    affected = dict.fromkeys(COMPONENTS, False)
    for raw_path in paths:
        path = raw_path.removeprefix("./")
        if not path:
            continue
        if path.startswith(".github/workflows/") or path in CHANGE_DETECTION_PATHS:
            return dict.fromkeys(COMPONENTS, True)
        if path.startswith(".github/") or path in {
            ".dockerignore",
            ".gitignore",
            ".gitattributes",
            "web/vercel.json",
        }:
            affected["infra"] = True
        if path in PUBLICATION_DOCKER_CONTEXT_PATHS:
            affected["agent"] = True
            affected["eval"] = True
            affected["infra"] = True
        if path in {
            "scripts/gcp_project_readiness_contract.json",
            "scripts/ops_foundation_live_toolchain.py",
            "scripts/tests/test_ops_foundation_live_toolchain.py",
        }:
            affected["agent"] = True
        if path.startswith("protocol/") or path.startswith("content/"):
            affected["web"] = True
            affected["agent"] = True
            affected["eval"] = True
            continue
        if path.startswith("web/"):
            affected["web"] = True
        if path in PUBLICATION_SEMANTICS_WEB_PATHS:
            affected["agent"] = True
            affected["eval"] = True
        if (
            path.startswith("agent/")
            or (path.startswith("scripts/") and path not in OPS_FOUNDATION_PATHS)
            or path in ROOT_AGENT_PATHS
        ):
            affected["agent"] = True
            affected["eval"] = True
        if path.startswith("eval/"):
            affected["eval"] = True
        if path.startswith("infra/") or path in OPS_FOUNDATION_PATHS:
            affected["infra"] = True
    return affected


def _forces_every_job(path: str) -> bool:
    return path.startswith(".github/workflows/") or path in CHANGE_DETECTION_PATHS


def wiki_affected(paths: Iterable[str]) -> bool:
    """The wiki contract reads wiki pages and the source files they cite."""
    return any(
        _forces_every_job(path)
        or path in WIKI_CONTRACT_PATHS
        or path.startswith(WIKI_CONTRACT_PREFIXES)
        for path in (raw.removeprefix("./") for raw in paths)
    )


def protocol_affected(paths: Iterable[str]) -> bool:
    """The protocol contract covers locked schemas, bindings, and fixtures."""
    return any(
        _forces_every_job(path)
        or path in PROTOCOL_CONTRACT_PATHS
        or path.startswith("protocol/")
        for path in (raw.removeprefix("./") for raw in paths)
    )


def runtime_affected(paths: Iterable[str]) -> bool:
    """Only known presentation paths may bypass auth and chat integration."""
    # Posts reach the runtime only as corpus data, which ci/agent and ci/eval
    # already rebuild; they never change auth or chat code.
    paths = [
        path for path in paths if not path.removeprefix("./").startswith("content/")
    ]
    if classify_paths(paths)["agent"]:
        return True
    presentation_prefixes = (
        "web/app/blog/",
        "web/components/blog/",
        "web/app/projects/",
    )
    # Server routes under web/app/blog/ are not presentation: the chat journey
    # resolves blog content through them.
    runtime_prefixes = ("web/app/blog/api/",)
    # The shared navbar renders these on every page, chat included, so a change
    # here can break a journey no presentation-only check covers. Kept in sync by
    # test_shared_navbar_blog_imports_are_runtime_affecting.
    shared_presentation_files = {
        "web/components/blog/blog-tree-provider.tsx",
        "web/components/blog/command-palette-dynamic.tsx",
        "web/components/blog/command-palette.tsx",
        "web/components/blog/nav-sidebar.tsx",
    }
    presentation_files = {
        "web/lib/blog.tsx",
        "web/lib/blog.test.tsx",
        "web/components/project-list.tsx",
        "web/components/project-timeline.tsx",
        "web/tests/site/site-accessibility.pw.ts",
    }
    return any(
        path.startswith("web/")
        and (
            path.startswith(runtime_prefixes)
            or path in shared_presentation_files
            or (
                not path.startswith(presentation_prefixes)
                and path not in presentation_files
            )
        )
        for path in paths
    )


def changed_paths(
    base: str,
    head: str,
    *,
    cwd: Path | None = None,
) -> list[str]:
    """Return NUL-safe names changed between two exact commits."""
    for label, value in (("base", base), ("head", head)):
        if SHA_PATTERN.fullmatch(value) is None:
            raise ChangeDetectionError(
                f"{label} SHA must be a full lowercase commit SHA, got {value!r}"
            )
    try:
        result = subprocess.run(
            ["git", "diff", "--no-renames", "--name-only", "-z", base, head],
            check=True,
            capture_output=True,
            cwd=cwd,
        )
    except subprocess.CalledProcessError as exc:
        detail = exc.stderr.decode(errors="replace").strip()
        raise ChangeDetectionError(
            f"git diff failed for {base}..{head}: {detail}"
        ) from exc
    return [
        entry.decode(errors="surrogateescape")
        for entry in result.stdout.split(b"\0")
        if entry
    ]


def detect(event: str, base: str, head: str) -> dict[str, bool]:
    """Fail open to all work only when an event has no meaningful base."""
    if event == "workflow_dispatch" or not base or base == ALL_ZERO_SHA:
        return dict.fromkeys(COMPONENTS, True)
    return classify_paths(changed_paths(base, head))


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--event", required=True)
    parser.add_argument("--base", default="")
    parser.add_argument("--head", required=True)
    parser.add_argument("--output", type=Path, required=True)
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    try:
        affected = detect(args.event, args.base, args.head)
        if (
            args.event == "workflow_dispatch"
            or not args.base
            or args.base == ALL_ZERO_SHA
        ):
            affected.update(runtime=True, wiki=True, protocol=True)
        else:
            paths = changed_paths(args.base, args.head)
            affected.update(
                runtime=runtime_affected(paths),
                wiki=wiki_affected(paths),
                protocol=protocol_affected(paths),
            )
        with args.output.open("a", encoding="utf-8") as output:
            for component in (*COMPONENTS, *BOUNDARIES):
                value = str(affected[component]).lower()
                output.write(f"{component}={value}\n")
                print(f"{component}={value}")
    except (ChangeDetectionError, OSError) as exc:
        print(f"CI change detection failed: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
