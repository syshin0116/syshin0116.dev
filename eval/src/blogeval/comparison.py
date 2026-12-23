"""Paired comparisons over one verified run: exact tests, intervals, judged share."""

from __future__ import annotations

import random
from collections.abc import Mapping, Sequence
from fractions import Fraction
from math import comb
from typing import TYPE_CHECKING

from agent.retrieval.protocol import DocId

if TYPE_CHECKING:
    from blogeval.runner import EvaluationRun, MethodResult

COMPARISON_SCHEMA = "blogeval-comparison-v1"
DEFAULT_RESAMPLES = 10_000
DEFAULT_SEED = 20261223


class ComparisonError(ValueError):
    """The requested comparison does not fit the recorded run."""


def exact_sign_p(wins: int, losses: int) -> float:
    """Two-sided exact sign test; for binary metrics this is exact McNemar."""

    discordant = wins + losses
    if discordant == 0:
        return 1.0
    tail = sum(comb(discordant, count) for count in range(min(wins, losses) + 1))
    return float(min(Fraction(1), Fraction(2 * tail, 2**discordant)))


def holm_adjust(p_values: Sequence[float]) -> tuple[float, ...]:
    """Holm step-down adjusted p-values, in the input order."""

    adjusted = [0.0] * len(p_values)
    running = 0.0
    order = sorted(range(len(p_values)), key=lambda index: p_values[index])
    for step, index in enumerate(order):
        running = max(running, (len(p_values) - step) * p_values[index])
        adjusted[index] = min(1.0, running)
    return tuple(adjusted)


def cluster_bootstrap_ci(
    differences: Sequence[float],
    clusters: Sequence[object],
    *,
    resamples: int = DEFAULT_RESAMPLES,
    seed: int = DEFAULT_SEED,
) -> tuple[float, float]:
    """Percentile 95% interval of the mean, resampling whole clusters.

    Aliases of one target document succeed or fail together, so resampling single
    queries would understate the uncertainty.
    """

    totals: dict[object, tuple[float, int]] = {}
    for difference, cluster in zip(differences, clusters, strict=True):
        total, count = totals.get(cluster, (0.0, 0))
        totals[cluster] = (total + difference, count + 1)
    groups = list(totals.values())
    generator = random.Random(seed)
    means = []
    for _ in range(resamples):
        sample = generator.choices(groups, k=len(groups))
        means.append(sum(total for total, _ in sample) / sum(n for _, n in sample))
    means.sort()
    return means[int(0.025 * resamples)], means[int(0.975 * (resamples - 1))]


def judged_at(
    ranking: Sequence[DocId],
    judged: frozenset[DocId],
    cutoff: int,
) -> float | None:
    """Share of the returned top documents the owner judged; None if none returned."""

    top = ranking[:cutoff]
    if not top:
        return None
    return sum(doc_id in judged for doc_id in top) / len(top)


def _judged_shares(
    method: MethodResult,
    judged: Mapping[str, frozenset[DocId]],
    cutoffs: Sequence[int],
) -> dict[str, float | None]:
    shares: dict[str, float | None] = {}
    for cutoff in cutoffs:
        values = [
            value
            for query in method.queries
            if (
                value := judged_at(
                    query.retrieved_doc_ids, judged[query.query_id], cutoff
                )
            )
            is not None
        ]
        shares[f"judged@{cutoff}"] = (
            round(sum(values) / len(values), 6) if values else None
        )
    return shares


def compare_run(
    run: EvaluationRun,
    *,
    baseline: str,
    cutoffs: Sequence[int] | None = None,
    resamples: int = DEFAULT_RESAMPLES,
    seed: int = DEFAULT_SEED,
    judged: Mapping[str, frozenset[DocId]] | None = None,
) -> dict[str, object]:
    """Compare every method with ``baseline`` on each per-query metric.

    Holm correction covers the rows of this report only, so choose the baseline and
    cutoffs before looking at the scores.
    """

    methods = {method.method_id: method for method in run.methods}
    if baseline not in methods:
        raise ComparisonError(f"baseline {baseline!r} is not a method in this run")
    if len(methods) < 2:
        raise ComparisonError("a comparison needs at least two methods")
    selected = tuple(cutoffs or run.cutoffs)
    if not set(selected) <= set(run.cutoffs):
        raise ComparisonError(f"every cutoff must be one of the run's {run.cutoffs}")
    if judged is not None and set(judged) != {
        qrel.query_id for qrel in run.dataset.qrels
    }:
        raise ComparisonError("the topic review must cover exactly the run's queries")

    clusters = [
        tuple(str(doc_id) for doc_id in query.relevant_doc_ids)
        for query in methods[baseline].queries
    ]
    names = [
        name
        for cutoff in selected
        for name in sorted(methods[baseline].metrics.values)
        if name.endswith(f"@{cutoff}")
        # MRR@1 is hit@1; testing it twice would only inflate the correction.
        and name != "mrr@1"
    ]
    rows: list[dict[str, object]] = []
    for name in names:
        base = [item.values[name] for item in methods[baseline].metrics.per_query]
        for method_id, method in sorted(methods.items()):
            if method_id == baseline:
                continue
            other = [item.values[name] for item in method.metrics.per_query]
            exact = [left - right for left, right in zip(base, other, strict=True)]
            wins = sum(value > 0 for value in exact)
            losses = sum(value < 0 for value in exact)
            low, high = cluster_bootstrap_ci(
                [float(value) for value in exact],
                clusters,
                resamples=resamples,
                seed=seed,
            )
            rows.append(
                {
                    "baseline_losses": losses,
                    "baseline_wins": wins,
                    "ci95": [round(low, 6), round(high, 6)],
                    "difference": round(float(sum(exact) / len(exact)), 6),
                    "method": method_id,
                    "metric": name,
                    "p_exact_sign": exact_sign_p(wins, losses),
                }
            )
    adjusted = holm_adjust([float(str(row["p_exact_sign"])) for row in rows])
    for row, value in zip(rows, adjusted, strict=True):
        row["p_holm"] = value

    report: dict[str, object] = {
        "baseline": baseline,
        "bootstrap": {"resamples": resamples, "seed": seed, "unit": "target-documents"},
        "cluster_count": len(set(clusters)),
        "comparison_count": len(rows),
        "comparisons": rows,
        "dataset_id": run.dataset.dataset_id,
        "query_count": len(clusters),
        "run_id": run.run_id,
        "schema": COMPARISON_SCHEMA,
    }
    if judged is not None:
        report["judged"] = {
            method_id: _judged_shares(method, judged, selected)
            for method_id, method in sorted(methods.items())
        }
    return report


__all__ = [
    "COMPARISON_SCHEMA",
    "ComparisonError",
    "cluster_bootstrap_ci",
    "compare_run",
    "exact_sign_p",
    "holm_adjust",
    "judged_at",
]
