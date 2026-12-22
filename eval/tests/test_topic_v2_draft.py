"""Contract checks for the topic-v2 seed and its unreviewed agent draft labels."""

from __future__ import annotations

import json
from pathlib import Path

from agent.retrieval.protocol import DocId

from blogeval.topic_review import load_topic_seed

QUERYSETS = Path(__file__).parents[1] / "querysets"
CONTENT = Path(__file__).parents[2] / "content"


def _draft() -> dict:
    return json.loads(
        (QUERYSETS / "topic-v2.draft-labels.json").read_text(encoding="utf-8")
    )


def test_topic_v2_seed_reuses_the_smoke_candidate_policy() -> None:
    seed = load_topic_seed(QUERYSETS / "topic-v2.seed.json")
    smoke = load_topic_seed(QUERYSETS / "topic-smoke-v1.seed.json")

    assert seed.dataset_id == "topic-v2"
    assert 30 <= len(seed.queries) <= 50
    assert seed.method_ids == smoke.method_ids
    assert seed.candidate_limit_per_method == smoke.candidate_limit_per_method


def test_draft_labels_cover_exactly_the_seed_queries() -> None:
    seed = load_topic_seed(QUERYSETS / "topic-v2.seed.json")
    draft = _draft()

    assert draft["dataset_id"] == seed.dataset_id
    assert {q["query_id"]: q["query"] for q in draft["queries"]} == {
        q.query_id: q.query for q in seed.queries
    }


def test_draft_labels_are_marked_unreviewed_and_never_owner_gold() -> None:
    draft = _draft()

    assert draft["schema"] == "blogeval-topic-draft-labels-v1"
    assert draft["label_status"] == "agent-draft-unreviewed"
    assert not (QUERYSETS / "topic-v2.json").exists()


def test_draft_labels_point_at_existing_source_posts_with_valid_grades() -> None:
    for query in _draft()["queries"]:
        doc_ids = [label["doc_id"] for label in query["labels"]]
        assert len(doc_ids) >= 2, query["query_id"]
        assert len(doc_ids) == len(set(doc_ids)), query["query_id"]
        assert any(label["grade"] == 2 for label in query["labels"])
        for label in query["labels"]:
            DocId(label["doc_id"])
            assert label["grade"] in (1, 2)
            assert label["rationale"].strip()
            assert not label["doc_id"].startswith("wiki/")
            assert (CONTENT / label["doc_id"]).is_file(), label["doc_id"]
