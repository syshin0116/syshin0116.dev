"""Contract checks for the topic-v2 seed and its unreviewed agent draft labels."""

from __future__ import annotations

import json
from pathlib import Path

from agent.retrieval.protocol import DocId

from blogeval.cli import DEFAULT_CUTOFFS
from blogeval.registry import registry
from blogeval.topic_review import load_topic_seed

QUERYSETS = Path(__file__).parents[1] / "querysets"
CONTENT = Path(__file__).parents[2] / "content"


def _draft() -> dict:
    return json.loads(
        (QUERYSETS / "topic-v2.draft-labels.json").read_text(encoding="utf-8")
    )


def test_topic_v2_pool_covers_every_registered_dense_and_fusion_arm() -> None:
    seed = load_topic_seed(QUERYSETS / "topic-v2.seed.json")
    smoke = load_topic_seed(QUERYSETS / "topic-smoke-v1.seed.json")

    assert seed.dataset_id == "topic-v2"
    assert 30 <= len(seed.queries) <= 50
    # A method missing from the pool is judged only on documents others found.
    assert set(seed.method_ids) == set(smoke.method_ids) | {
        method_id
        for method_id in registry.retrievable
        if method_id.startswith(("dense-", "rrf-bm25-"))
    }
    # Deep enough to judge everything the largest reported cutoff can see.
    assert seed.candidate_limit_per_method == max(DEFAULT_CUTOFFS)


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
    # Once the owner finalizes the set, its gold must come from the sealed review.
    gold = QUERYSETS / "topic-v2.json"
    if gold.exists():
        labels = json.loads(gold.read_text(encoding="utf-8"))["labels"]
        assert labels["status"] == "owner-reviewed"
        assert (QUERYSETS / "topic-v2.review.json").exists()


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
