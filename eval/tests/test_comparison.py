from __future__ import annotations

import json
from pathlib import Path

import pytest
from agent.retrieval.protocol import DocId
from agent.retrieval.registry import RetrieverRegistry

from blogeval.comparison import (
    ComparisonError,
    compare_run,
    exact_sign_p,
    holm_adjust,
    judged_at,
)
from blogeval.runner import run_evaluation
from conftest import MemoryCorpus, RankedRetriever


@pytest.mark.parametrize(
    ("wins", "losses", "expected"),
    [(5, 1, 0.21875), (4, 0, 0.125), (6, 0, 0.03125), (3, 3, 1.0), (0, 0, 1.0)],
)
def test_exact_sign_test_matches_hand_computed_values(
    wins: int, losses: int, expected: float
) -> None:
    assert exact_sign_p(wins, losses) == expected
    assert exact_sign_p(losses, wins) == expected


def test_holm_adjustment_is_step_down_monotone_and_order_preserving() -> None:
    assert holm_adjust((0.21875, 0.125, 0.03125)) == (0.25, 0.25, 0.09375)
    assert holm_adjust((0.01, 0.02, 0.9)) == pytest.approx((0.03, 0.04, 0.9))
    assert holm_adjust(()) == ()


def test_judged_at_counts_only_reviewed_documents_in_the_cutoff() -> None:
    ranking = (DocId("AI/a.md"), DocId("AI/b.md"), DocId("AI/c.md"))
    judged = frozenset({DocId("AI/a.md"), DocId("AI/c.md")})

    assert judged_at(ranking, judged, 1) == 1.0
    assert judged_at(ranking, judged, 2) == 0.5
    # A short ranking is measured over what it returned, not padded.
    assert judged_at(ranking[:1], judged, 5) == 1.0
    assert judged_at((), judged, 5) is None


def _run(memory_corpus: MemoryCorpus, known_dataset, rankings: dict[str, dict]):
    registry = RetrieverRegistry()
    for method_id, ranking in rankings.items():
        registry.register(
            method_id,
            RankedRetriever,
            implementation_id=f"tests:{method_id}@1",
            config={"rankings": ranking},
            data_dependencies=("corpus:published-markdown",),
            servable=False,
        )
    return run_evaluation(
        corpus=memory_corpus,
        dataset=known_dataset,
        content_tree_sha="a" * 40,
        method_ids=tuple(sorted(rankings)),
        cutoffs=(1, 2),
        registry=registry,
    )


RIGHT = {"alpha": ["AI/alpha.md"], "beta": ["AI/beta.md"]}
WRONG = {"alpha": ["AI/beta.md"], "beta": ["AI/alpha.md"]}
SECOND = {
    "alpha": ["AI/beta.md", "AI/alpha.md"],
    "beta": ["AI/alpha.md", "AI/beta.md"],
}


def test_compare_run_reports_paired_wins_clusters_and_intervals(
    memory_corpus: MemoryCorpus, known_dataset
) -> None:
    run = _run(
        memory_corpus,
        known_dataset,
        {"method-right": RIGHT, "method-second": SECOND, "method-wrong": WRONG},
    )

    report = compare_run(run, baseline="method-right", cutoffs=(1,), resamples=200)

    assert report["query_count"] == 2
    assert report["cluster_count"] == 2
    assert report["comparison_count"] == 2
    second, wrong = [
        item for item in report["comparisons"] if item["metric"] == "hit@1"
    ]
    assert (second["method"], wrong["method"]) == ("method-second", "method-wrong")
    assert (wrong["baseline_wins"], wrong["baseline_losses"]) == (2, 0)
    assert wrong["difference"] == 1.0
    assert wrong["ci95"] == [1.0, 1.0]
    assert wrong["p_exact_sign"] == 0.5
    assert wrong["p_holm"] == 1.0
    assert json.dumps(report) == json.dumps(
        compare_run(run, baseline="method-right", cutoffs=(1,), resamples=200)
    )


def test_bootstrap_resamples_whole_target_clusters() -> None:
    from blogeval.comparison import cluster_bootstrap_ci

    # Nine aliases of one target win together; one other target loses. Resampling
    # queries would give a tight interval, resampling targets must not.
    differences = (1.0,) * 9 + (-1.0,)
    clusters = ("hub",) * 9 + ("other",)

    assert cluster_bootstrap_ci(differences, clusters, resamples=500, seed=1) == (
        -1.0,
        1.0,
    )
    low, _ = cluster_bootstrap_ci(
        differences, tuple(map(str, range(10))), resamples=500, seed=1
    )
    assert low > 0


def test_compare_run_rejects_unknown_baseline_or_cutoff(
    memory_corpus: MemoryCorpus, known_dataset
) -> None:
    run = _run(memory_corpus, known_dataset, {"method-a": RIGHT, "method-b": WRONG})

    with pytest.raises(ComparisonError, match="baseline"):
        compare_run(run, baseline="method-z", cutoffs=(1,))
    with pytest.raises(ComparisonError, match="cutoff"):
        compare_run(run, baseline="method-a", cutoffs=(5,))


def test_compare_run_reports_judged_share_per_method(
    memory_corpus: MemoryCorpus, known_dataset, tmp_path: Path
) -> None:
    run = _run(memory_corpus, known_dataset, {"method-a": SECOND, "method-b": WRONG})
    judged = {
        "known-alpha": frozenset({DocId("AI/alpha.md")}),
        "known-beta": frozenset({DocId("AI/alpha.md"), DocId("AI/beta.md")}),
    }

    report = compare_run(
        run, baseline="method-a", cutoffs=(1, 2), resamples=50, judged=judged
    )

    assert report["judged"]["method-a"] == {"judged@1": 0.5, "judged@2": 0.75}
    assert report["judged"]["method-b"] == {"judged@1": 0.5, "judged@2": 0.5}
