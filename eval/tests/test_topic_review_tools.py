"""The browser review tools: per-query pools and exports bound to one manifest."""

from __future__ import annotations

import json
import os
import re
import subprocess
import sys
from pathlib import Path

import pytest

TOOLS = Path(__file__).parents[1] / "tools"
DATASET = "topic-fixture"
DOC_IDS = ("AI/alpha.md", "AI/beta.md", "Dev/gamma.md")


def _review() -> dict:
    def query(query_id: str, doc_ids: tuple[str, ...]) -> dict:
        return {
            "additional_relevant_doc_ids": [],
            "candidate_pool_complete": False,
            "candidates": [
                {
                    "blind_id": f"{query_id}-{index}",
                    "doc_id": doc_id,
                    "judgement": "pending",
                }
                for index, doc_id in enumerate(doc_ids)
            ],
            "query": query_id,
            "query_id": query_id,
        }

    return {
        "candidate_generation": {"methods": []},
        "corpus": {"fingerprint": "sha256:" + "0" * 64},
        "dataset_id": DATASET,
        "labels": {"status": "pending-owner-review"},
        "queries": [
            query("topic-one", ("AI/alpha.md",)),
            query("topic-two", ("AI/beta.md",)),
        ],
        "schema": "blogeval-topic-review-v1",
        "seed_checksum": "sha256:" + "1" * 64,
    }


@pytest.fixture
def workspace(tmp_path: Path) -> Path:
    index = tmp_path / "agent/.index"
    for doc_id in DOC_IDS:
        post = index / "posts" / doc_id
        post.parent.mkdir(parents=True, exist_ok=True)
        post.write_text("본문 </script><b>코드 예시</b>", encoding="utf-8")
    (index / "catalog.json").write_text(
        json.dumps({"documents": [{"doc_id": d, "title": d} for d in DOC_IDS]}),
        encoding="utf-8",
    )
    (tmp_path / "eval/querysets").mkdir(parents=True)
    _write_review(tmp_path, _review())
    return tmp_path


def _review_path(workspace: Path) -> Path:
    return workspace / f"eval/querysets/{DATASET}.review.json"


def _write_review(workspace: Path, review: dict) -> None:
    _review_path(workspace).write_text(json.dumps(review), encoding="utf-8")


def _run(script: str, *arguments: object) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, str(TOOLS / script), *map(str, arguments)],
        check=False,
        capture_output=True,
        env={**os.environ, "TOPIC_DATASET": DATASET},
        text=True,
    )


def _page(workspace: Path) -> tuple[str, dict]:
    output = workspace / "page.html"
    result = _run("build_topic_review_ui.py", workspace, output)
    assert result.returncode == 0, result.stderr
    html = output.read_text(encoding="utf-8")
    match = re.search(r"^const DATA = (.*);$", html, re.MULTILINE)
    assert match is not None
    return html, json.loads(match.group(1))


def _export(workspace: Path, **state: object) -> dict:
    _, data = _page(workspace)
    return {
        "review": data["review"],
        "judgements": {},
        "additions": {},
        "complete": {},
        **state,
    }


def _apply(
    workspace: Path, export: dict, *flags: str
) -> subprocess.CompletedProcess[str]:
    path = workspace / "decisions.json"
    path.write_text(json.dumps(export), encoding="utf-8")
    return _run("apply_topic_review_decisions.py", path, workspace, *flags)


def test_a_document_pooled_for_one_query_can_be_added_to_another(
    workspace: Path,
) -> None:
    result = _apply(
        workspace, _export(workspace, additions={"topic-two": ["AI/alpha.md"]})
    )

    assert result.returncode == 0, result.stderr
    review = json.loads(_review_path(workspace).read_text(encoding="utf-8"))
    assert review["queries"][1]["additional_relevant_doc_ids"] == ["AI/alpha.md"]


def test_a_document_cannot_be_added_to_the_query_that_pooled_it(
    workspace: Path,
) -> None:
    result = _apply(
        workspace, _export(workspace, additions={"topic-one": ["AI/alpha.md"]})
    )

    assert result.returncode != 0
    assert "already a pooled candidate" in result.stderr


@pytest.mark.parametrize("mutation", ["missing", "dataset", "pool"])
def test_apply_rejects_an_export_from_another_review(
    workspace: Path, mutation: str
) -> None:
    export = _export(workspace)
    if mutation == "missing":
        del export["review"]
    elif mutation == "dataset":
        export["review"]["dataset_id"] = "topic-other"
    else:
        changed = _review()
        changed["seed_checksum"] = "sha256:" + "2" * 64
        _write_review(workspace, changed)
    before = _review_path(workspace).read_bytes()

    result = _apply(workspace, export)

    assert result.returncode != 0
    assert "different topic review" in result.stderr
    assert _review_path(workspace).read_bytes() == before


@pytest.mark.parametrize(
    "saved_state",
    [
        {"judgements": {"topic-one-0": "relevant"}},
        {"additions": {"topic-one": ["AI/beta.md"]}},
        {"complete": {"topic-one": True}},
    ],
)
def test_apply_refuses_to_clear_saved_decisions_silently(
    workspace: Path, saved_state: dict
) -> None:
    empty = _export(workspace)
    judged = _export(workspace, **saved_state)
    assert _apply(workspace, judged).returncode == 0
    saved = _review_path(workspace).read_bytes()

    refused = _apply(workspace, empty)

    assert refused.returncode != 0
    assert "--allow-clearing" in refused.stderr
    assert _review_path(workspace).read_bytes() == saved
    assert _apply(workspace, empty, "--allow-clearing").returncode == 0


def test_apply_accepts_a_later_export_after_an_earlier_partial_one(
    workspace: Path,
) -> None:
    first = _export(workspace, judgements={"topic-one-0": "relevant"})
    second = {
        **first,
        "judgements": {"topic-one-0": "relevant", "topic-two-0": "not-relevant"},
    }

    assert _apply(workspace, first).returncode == 0
    assert _apply(workspace, second).returncode == 0


def test_page_embeds_the_review_identity_and_escapes_post_markup(
    workspace: Path,
) -> None:
    html, data = _page(workspace)

    assert data["review"]["dataset_id"] == DATASET
    assert data["review"]["pool_checksum"].startswith("sha256:")
    assert data["docs"]["AI/alpha.md"]["body"] == "본문 </script><b>코드 예시</b>"
    # A post containing </script> must not end the page's own script element.
    assert html.count("</script>") == 1
