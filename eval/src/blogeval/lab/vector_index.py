"""Vector indexes that search a loaded embedding artifact.

Each vector database gets one adapter implementing ``VectorIndex``. Methods
built from an artifact and an index are named ``<artifact>@<index>``, for
example ``dense-e5@exact``.
"""

from __future__ import annotations

import math
from collections.abc import Callable, Sequence
from typing import Protocol

from agent.retrieval.protocol import DocId

from blogeval.lab.embedding_artifact import EmbeddingArtifact

type ScoredDoc = tuple[float, DocId]
type DocFilter = Callable[[DocId], bool]


class VectorIndex(Protocol):
    """Adapter contract: load an artifact once, then answer vector queries.

    ``index_id`` enters the method ID and fingerprint, so it must differ whenever
    the engine or a setting that can change rankings differs.
    """

    index_id: str

    def load(self, artifact: EmbeddingArtifact) -> None: ...

    def search(
        self,
        vector: Sequence[float],
        k: int,
        filter: DocFilter | None = None,
    ) -> tuple[ScoredDoc, ...]: ...


class ExactScanIndex:
    """Score every vector by exact cosine similarity; ties break by doc id."""

    index_id = "exact"

    def __init__(self) -> None:
        self._doc_ids: tuple[DocId, ...] = ()
        self._vectors: tuple[tuple[float, ...], ...] = ()

    def load(self, artifact: EmbeddingArtifact) -> None:
        self._doc_ids = artifact.doc_ids
        self._vectors = artifact.vectors

    def search(
        self,
        vector: Sequence[float],
        k: int,
        filter: DocFilter | None = None,
    ) -> tuple[ScoredDoc, ...]:
        ordered = sorted(
            (
                (
                    math.fsum(
                        query_value * document_value
                        for query_value, document_value in zip(
                            vector, document_vector, strict=True
                        )
                    ),
                    doc_id,
                )
                for doc_id, document_vector in zip(
                    self._doc_ids, self._vectors, strict=True
                )
                if filter is None or filter(doc_id)
            ),
            key=lambda item: (-item[0], str(item[1])),
        )
        return tuple(ordered[:k])


__all__ = ["DocFilter", "ExactScanIndex", "ScoredDoc", "VectorIndex"]
