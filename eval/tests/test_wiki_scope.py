from __future__ import annotations

from collections.abc import Mapping

import pytest
from agent.retrieval import registry as agent_registry
from agent.retrieval.protocol import DocId, Hit, Retrieval

from blogeval.methods.wiki_scope import (
    SOURCE_ONLY_CONFIG,
    SOURCE_ONLY_METHOD_ID,
    WIKI_FIRST_CONFIG,
    WIKI_FIRST_METHOD_ID,
    SourceOnlyRetriever,
    WikiFirstRetriever,
)
from blogeval.registry import _scoped_identity, registry
from conftest import MemoryCorpus

HUB = """---
title: hub
---
본문[^1][^2]

[^1]: content/AI/cited-late.md#절
[^2]: content/AI/cited-missing.md
[^3]: https://example.com/external
"""
CORPUS = MemoryCorpus(
    {
        DocId("AI/top.md"): "top",
        DocId("AI/cited-late.md"): "cited late",
        DocId("AI/cited-missing.md"): "cited but not in base candidates",
        DocId("AI/other.md"): "other",
        DocId("wiki/index.md"): "index without footnotes",
        DocId("wiki/hub.md"): HUB,
    }
)
FINGERPRINT = "sha256:" + "1" * 64


class FixedRetriever:
    def __init__(self, rankings: Mapping[str, tuple[str, ...]]) -> None:
        self._rankings = rankings

    def retrieve(self, query: str, *, limit: int = 10) -> Retrieval:
        return Retrieval(
            query=query,
            hits=tuple(
                Hit(doc_id=DocId(doc_id), rank=rank, score=None)
                for rank, doc_id in enumerate(self._rankings.get(query, ())[:limit], 1)
            ),
        )


BASE = FixedRetriever(
    {
        "q": (
            "AI/top.md",
            "wiki/index.md",
            "wiki/hub.md",
            "AI/other.md",
            "AI/cited-late.md",
        ),
        "deep": (
            "AI/top.md",
            "AI/other.md",
            "AI/cited-late.md",
            "wiki/index.md",
            "AI/cited-missing.md",
            "wiki/hub.md",
        ),
    }
)


def _create(retriever_type, config, method_id):
    return retriever_type(
        corpus=CORPUS,
        base=("bm25", FINGERPRINT, BASE),
        config=config,
        method_id=method_id,
        implementation_id="blogeval.tests:fixture@1",
    )


def test_source_only_drops_wiki_pages_and_keeps_base_order() -> None:
    retriever = _create(SourceOnlyRetriever, SOURCE_ONLY_CONFIG, SOURCE_ONLY_METHOD_ID)

    result = retriever.retrieve("q", limit=10)

    assert result.doc_ids() == (
        DocId("AI/top.md"),
        DocId("AI/other.md"),
        DocId("AI/cited-late.md"),
    )
    assert [hit.metadata["base_rank"] for hit in result.hits] == [1, 4, 5]


def test_wiki_first_promotes_footnoted_sources_and_never_returns_wiki() -> None:
    retriever = _create(WikiFirstRetriever, WIKI_FIRST_CONFIG, WIKI_FIRST_METHOD_ID)

    result = retriever.retrieve("q", limit=10)

    # Cited posts lead: the one the base ranked comes before the one it missed.
    assert result.doc_ids() == (
        DocId("AI/cited-late.md"),
        DocId("AI/cited-missing.md"),
        DocId("AI/top.md"),
        DocId("AI/other.md"),
    )
    assert result.hits[0].metadata["via_wiki"] == ("wiki/hub.md",)
    assert result.hits[2].metadata["via_wiki"] == ()
    # Base ranks count wiki pages too, exactly as the base method ranked them.
    assert [hit.metadata["base_rank"] for hit in result.hits] == [5, None, 1, 4]
    assert result.as_dict() == retriever.retrieve("q", limit=10).as_dict()


def test_wiki_first_order_does_not_depend_on_the_requested_limit() -> None:
    fillers = [f"AI/filler-{index:03d}.md" for index in range(80)]
    corpus = MemoryCorpus(
        {
            **{DocId(doc_id): "filler" for doc_id in fillers},
            DocId("AI/first-footnote.md"): "ranked last",
            DocId("AI/second-footnote.md"): "ranked before it",
            DocId("wiki/hub.md"): (
                "[^1]: content/AI/first-footnote.md\n"
                "[^2]: content/AI/second-footnote.md\n"
            ),
        }
    )
    ranking = (
        "wiki/hub.md",
        *fillers,
        "AI/second-footnote.md",
        "AI/first-footnote.md",
    )
    retriever = WikiFirstRetriever(
        corpus=corpus,
        base=("bm25", FINGERPRINT, FixedRetriever({"q": ranking})),
        config=WIKI_FIRST_CONFIG,
        method_id=WIKI_FIRST_METHOD_ID,
        implementation_id="blogeval.tests:fixture@1",
    )

    short = retriever.retrieve("q", limit=5)

    assert short.doc_ids()[:2] == (
        DocId("AI/second-footnote.md"),
        DocId("AI/first-footnote.md"),
    )
    assert short.doc_ids() == retriever.retrieve("q", limit=80).doc_ids()[:5]


def test_wiki_first_ignores_a_wiki_page_below_the_gate() -> None:
    config = {**WIKI_FIRST_CONFIG, "wiki_gate_rank": 5}
    wiki_first = _create(WikiFirstRetriever, config, WIKI_FIRST_METHOD_ID)
    source_only = _create(
        SourceOnlyRetriever, SOURCE_ONLY_CONFIG, SOURCE_ONLY_METHOD_ID
    )

    assert wiki_first.retrieve("deep", limit=3).doc_ids() == (
        source_only.retrieve("deep", limit=3).doc_ids()
    )


def test_scoped_arms_reject_invalid_limits_and_mismatched_base() -> None:
    retriever = _create(SourceOnlyRetriever, SOURCE_ONLY_CONFIG, SOURCE_ONLY_METHOD_ID)
    assert retriever.retrieve("q", limit=0).hits == ()
    with pytest.raises(ValueError, match="limit"):
        retriever.retrieve("q", limit=-1)
    with pytest.raises(ValueError, match="base"):
        _create(
            SourceOnlyRetriever,
            {**SOURCE_ONLY_CONFIG, "base": "char-ngram"},
            SOURCE_ONLY_METHOD_ID,
        )


def test_scoped_arms_are_eval_only_and_fingerprint_their_base() -> None:
    for method_id in (SOURCE_ONLY_METHOD_ID, WIKI_FIRST_METHOD_ID):
        assert method_id in registry.retrievable
        assert method_id not in registry.servable
        assert method_id not in agent_registry.retrievable

    source_only = registry.retrievable[SOURCE_ONLY_METHOD_ID]
    assert source_only.config["base"] == "bm25"
    assert source_only.data_dependencies == (
        "artifact:bm25",
        "corpus:published-markdown",
    )
    # bm25 needs a published index, so exercise the identity with another base.
    identity = _scoped_identity(SOURCE_ONLY_METHOD_ID)(
        CORPUS, {**SOURCE_ONLY_CONFIG, "base": "char-ngram"}
    )
    assert identity["component_fingerprints"] == [
        {
            "fingerprint": registry.retrievable.fingerprint("char-ngram", CORPUS),
            "method_id": "char-ngram",
        }
    ]
