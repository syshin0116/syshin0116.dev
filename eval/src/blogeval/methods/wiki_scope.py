"""Corpus-scope arms that compare source posts, the mixed corpus, and wiki-first.

The deployed chat ranks wiki pages and source posts together (``bm25``, the mixed arm).
These two eval-only arms reuse the same base ranking so the only variable is how the
wiki layer is used:

* ``bm25-source-only`` drops wiki pages and keeps the base order of source posts.
* ``bm25-wiki-first`` looks for wiki pages near the top of the base ranking, follows
  their footnotes to the cited source posts, and ranks those first. Remaining source
  posts follow in base order. Its output never contains a wiki page, because answers
  cite source posts.
"""

from __future__ import annotations

import json
from collections.abc import Mapping

from agent.retrieval.fingerprint import canonical_config, retriever_fingerprint
from agent.retrieval.protocol import Corpus, DocId, Hit, Retrieval, Retriever
from agent.retrieval.registry import ResolvedRetriever
from agent.retrieval.wiki import document_kind, wiki_source_ids

SOURCE_ONLY_METHOD_ID = "bm25-source-only"
SOURCE_ONLY_IMPLEMENTATION_ID = "blogeval.methods.wiki_scope:create_source_only@1"
SOURCE_ONLY_CONFIG: dict[str, object] = {
    "base": "bm25",
    "candidate_multiplier": 4,
    "minimum_candidates": 50,
    "scope": "source-posts",
}
WIKI_FIRST_METHOD_ID = "bm25-wiki-first"
WIKI_FIRST_IMPLEMENTATION_ID = "blogeval.methods.wiki_scope:create_wiki_first@2"
WIKI_FIRST_CONFIG: dict[str, object] = {
    "base": "bm25",
    "candidate_depth": "full-corpus",
    "expansion": "footnoted-sources-by-base-rank",
    "max_wiki_pages": 2,
    "scope": "source-posts",
    "wiki_gate_rank": 5,
}


def _validated_limit(query: object, limit: object) -> int:
    if not isinstance(query, str):
        raise TypeError("query must be a string")
    if isinstance(limit, bool) or not isinstance(limit, int) or limit < 0:
        raise ValueError("limit must be a non-negative integer")
    return limit


class _ScopedRetriever:
    def __init__(
        self,
        *,
        corpus: Corpus,
        base: tuple[str, str, Retriever],
        config: Mapping[str, object],
        method_id: str,
        implementation_id: str,
    ) -> None:
        self._corpus = corpus
        self._base_method_id, base_fingerprint, self._base = base
        self._config = json.loads(canonical_config(config))
        if self._config.get("base") != self._base_method_id:
            raise ValueError("configured base method differs from the resolved base")
        self._method_id = method_id
        self._implementation_id = implementation_id
        self._identity = {
            **self._config,
            "component_fingerprints": [
                {"fingerprint": base_fingerprint, "method_id": self._base_method_id}
            ],
        }

    @property
    def identity_config(self) -> dict[str, object]:
        return json.loads(canonical_config(self._identity))

    @property
    def fingerprint(self) -> str:
        return retriever_fingerprint(
            method_id=self._method_id,
            implementation_id=self._implementation_id,
            config=self._identity,
            corpus_fingerprint=self._corpus.fingerprint,
        )

    def close(self) -> None:
        implementation = (
            self._base.implementation
            if isinstance(self._base, ResolvedRetriever)
            else self._base
        )
        close = getattr(implementation, "close", None)
        if callable(close):
            close()

    def _base_ranking(self, query: str, limit: int) -> tuple[DocId, ...]:
        if self._config.get("candidate_depth") == "full-corpus":
            candidates = len(self._corpus.doc_ids())
        else:
            candidates = max(
                int(self._config["minimum_candidates"]),
                limit * int(self._config["candidate_multiplier"]),
            )
        return self._base.retrieve(query, limit=candidates).doc_ids()


class SourceOnlyRetriever(_ScopedRetriever):
    """Base ranking with wiki pages removed."""

    def retrieve(self, query: str, *, limit: int = 10) -> Retrieval:
        limit = _validated_limit(query, limit)
        if limit == 0:
            return Retrieval(query=query)
        ranking = self._base_ranking(query, limit)
        posts = [doc_id for doc_id in ranking if document_kind(doc_id) == "post"]
        base_rank = {doc_id: rank for rank, doc_id in enumerate(ranking, start=1)}
        return Retrieval(
            query=query,
            hits=tuple(
                Hit(
                    doc_id=doc_id,
                    rank=rank,
                    score=None,
                    metadata={"base_rank": base_rank[doc_id]},
                )
                for rank, doc_id in enumerate(posts[:limit], start=1)
            ),
        )


class WikiFirstRetriever(_ScopedRetriever):
    """Promote the source posts cited by top-ranked wiki pages.

    Cited posts are ordered by their base rank, so the base ranks the whole corpus:
    a depth tied to ``limit`` would reorder the top results when ``limit`` grows.
    """

    def retrieve(self, query: str, *, limit: int = 10) -> Retrieval:
        limit = _validated_limit(query, limit)
        if limit == 0:
            return Retrieval(query=query)
        ranking = self._base_ranking(query, limit)
        published = self._corpus.doc_ids()
        gate = int(self._config["wiki_gate_rank"])
        max_pages = int(self._config["max_wiki_pages"])

        cited_by: dict[DocId, list[str]] = {}
        pages_used = 0
        for doc_id in ranking[:gate]:
            if pages_used >= max_pages:
                break
            if document_kind(doc_id) != "wiki":
                continue
            sources = wiki_source_ids(self._corpus.read(doc_id), published=published)
            if not sources:
                continue
            pages_used += 1
            for source in sources:
                cited_by.setdefault(source, []).append(str(doc_id))

        posts = [doc_id for doc_id in ranking if document_kind(doc_id) == "post"]
        base_rank = {doc_id: rank for rank, doc_id in enumerate(ranking, start=1)}
        citation_order = {doc_id: index for index, doc_id in enumerate(cited_by)}
        promoted = sorted(
            cited_by,
            key=lambda doc_id: (
                base_rank.get(doc_id, len(ranking) + 1),
                citation_order[doc_id],
            ),
        )
        promoted_set = set(promoted)
        ordered = promoted + [doc_id for doc_id in posts if doc_id not in promoted_set]
        return Retrieval(
            query=query,
            hits=tuple(
                Hit(
                    doc_id=doc_id,
                    rank=rank,
                    score=None,
                    metadata={
                        "base_rank": base_rank.get(doc_id),
                        "via_wiki": cited_by.get(doc_id, []),
                    },
                )
                for rank, doc_id in enumerate(ordered[:limit], start=1)
            ),
        )


__all__ = [
    "SOURCE_ONLY_CONFIG",
    "SOURCE_ONLY_IMPLEMENTATION_ID",
    "SOURCE_ONLY_METHOD_ID",
    "WIKI_FIRST_CONFIG",
    "WIKI_FIRST_IMPLEMENTATION_ID",
    "WIKI_FIRST_METHOD_ID",
    "SourceOnlyRetriever",
    "WikiFirstRetriever",
]
