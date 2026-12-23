"""Fingerprinted document embeddings built once and read by vector indexes.

An artifact fixes everything that decides the vectors: the embedding model and
its encode policy, how a document becomes text (the chunking policy), and the
frozen corpus. Indexes such as the exact scan in ``vector_index`` only read it,
so adding an index never touches embedding code.
"""

from __future__ import annotations

import hashlib
import json
import math
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Protocol

from agent.retrieval.fingerprint import canonical_config
from agent.retrieval.protocol import Corpus, DocId

from blogeval.jsonio import write_bytes_atomic

ARTIFACT_SCHEMA = "blogeval-embedding-artifact-v2"

type Vector = Sequence[float]


class EmbeddingBackend(Protocol):
    """Small seam that keeps deterministic fakes independent from torch."""

    def embed_documents(self, texts: Sequence[str]) -> Sequence[Vector]: ...

    def embed_query(self, text: str) -> Vector: ...


def unit_vector(
    value: Vector,
    *,
    dimension: int,
    location: str,
) -> tuple[float, ...]:
    """Validate a backend vector and return it L2-normalized."""

    if not isinstance(value, Sequence) or isinstance(value, (str, bytes)):
        raise ValueError(f"{location} must be a numeric vector")
    if len(value) != dimension:
        raise ValueError(f"{location} must contain exactly {dimension} dimensions")
    numbers: list[float] = []
    for item in value:
        if isinstance(item, bool):
            raise ValueError(f"{location} must contain only finite numbers")
        try:
            number = float(item)
        except (TypeError, ValueError) as exc:
            raise ValueError(f"{location} must contain only finite numbers") from exc
        if not math.isfinite(number):
            raise ValueError(f"{location} must contain only finite numbers")
        numbers.append(number)
    magnitude = math.sqrt(math.fsum(number * number for number in numbers))
    if not math.isfinite(magnitude) or magnitude == 0.0:
        raise ValueError(f"{location} must be non-zero")
    return tuple(number / magnitude for number in numbers)


def _require_unit_vector(value: Vector, *, dimension: int, location: str) -> None:
    """Reject a non-unit vector without renormalizing, so scores stay bit-exact."""

    normalized = unit_vector(value, dimension=dimension, location=location)
    if any(
        not math.isclose(left, right, rel_tol=1e-9, abs_tol=1e-12)
        for left, right in zip(value, normalized, strict=True)
    ):
        raise ValueError(f"{location} must be L2-normalized")


def artifact_fingerprint(
    *,
    artifact_id: str,
    embedding: Mapping[str, object],
    document_representation: str,
    corpus_fingerprint: str,
) -> str:
    """Identity of the inputs that decide the vectors, not of the vectors."""

    payload = canonical_config(
        {
            "artifact_id": artifact_id,
            "corpus_fingerprint": corpus_fingerprint,
            "document_representation": document_representation,
            "embedding": embedding,
            "schema": ARTIFACT_SCHEMA,
        }
    )
    return "sha256:" + hashlib.sha256(payload.encode("utf-8")).hexdigest()


def content_checksum(
    doc_ids: Sequence[DocId | str],
    vectors: Sequence[Vector],
) -> str:
    """Checksum what the file stores: every document ID with its exact vector."""

    digest = hashlib.sha256()
    for doc_id, vector in zip(doc_ids, vectors, strict=True):
        row = json.dumps([str(doc_id), [*map(float, vector)]], ensure_ascii=False)
        digest.update(row.encode("utf-8") + b"\n")
    return "sha256:" + digest.hexdigest()


@dataclass(frozen=True)
class EmbeddingArtifact:
    """Unit document vectors in doc-id order plus the inputs that made them."""

    artifact_id: str
    embedding: Mapping[str, object]
    document_representation: str
    corpus_fingerprint: str
    doc_ids: tuple[DocId, ...]
    vectors: tuple[tuple[float, ...], ...]

    def __post_init__(self) -> None:
        if len(self.doc_ids) != len(self.vectors):
            raise ValueError("artifact doc_ids and vectors must have the same length")
        dimension = self.dimension
        for doc_id, vector in zip(self.doc_ids, self.vectors, strict=True):
            _require_unit_vector(
                vector, dimension=dimension, location=f"artifact vector {doc_id}"
            )

    @property
    def dimension(self) -> int:
        return int(self.embedding["dimension"])

    @property
    def fingerprint(self) -> str:
        return artifact_fingerprint(
            artifact_id=self.artifact_id,
            embedding=self.embedding,
            document_representation=self.document_representation,
            corpus_fingerprint=self.corpus_fingerprint,
        )

    def to_json_bytes(self) -> bytes:
        return (
            json.dumps(
                {
                    "artifact_id": self.artifact_id,
                    "content_checksum": content_checksum(self.doc_ids, self.vectors),
                    "corpus_fingerprint": self.corpus_fingerprint,
                    "doc_ids": [str(doc_id) for doc_id in self.doc_ids],
                    "document_representation": self.document_representation,
                    "embedding": json.loads(canonical_config(self.embedding)),
                    "fingerprint": self.fingerprint,
                    "schema": ARTIFACT_SCHEMA,
                    "vectors": [list(vector) for vector in self.vectors],
                },
                ensure_ascii=False,
                allow_nan=False,
                sort_keys=True,
                separators=(",", ":"),
            )
            + "\n"
        ).encode("utf-8")

    @classmethod
    def from_json_bytes(cls, payload: bytes) -> EmbeddingArtifact:
        value = json.loads(payload)
        if not isinstance(value, dict) or value.get("schema") != ARTIFACT_SCHEMA:
            raise ValueError(f"embedding artifact schema must be {ARTIFACT_SCHEMA}")
        embedding = value["embedding"]
        artifact = cls(
            artifact_id=str(value["artifact_id"]),
            embedding=embedding,
            document_representation=str(value["document_representation"]),
            corpus_fingerprint=str(value["corpus_fingerprint"]),
            doc_ids=tuple(DocId(doc_id) for doc_id in value["doc_ids"]),
            vectors=tuple(tuple(map(float, vector)) for vector in value["vectors"]),
        )
        if artifact.fingerprint != value.get("fingerprint"):
            raise ValueError("embedding artifact fingerprint does not match its inputs")
        if content_checksum(artifact.doc_ids, artifact.vectors) != value.get(
            "content_checksum"
        ):
            raise ValueError(
                "embedding artifact documents or vectors do not match its content "
                "checksum"
            )
        return artifact

    def save(self, path: Path) -> None:
        write_bytes_atomic(path, self.to_json_bytes())

    @classmethod
    def load(
        cls,
        path: Path,
        *,
        expected_fingerprint: str | None = None,
    ) -> EmbeddingArtifact:
        artifact = cls.from_json_bytes(path.read_bytes())
        if expected_fingerprint is not None and artifact.fingerprint != (
            expected_fingerprint
        ):
            raise ValueError(
                "embedding artifact was built from different inputs than expected"
            )
        return artifact


def build_embedding_artifact(
    corpus: Corpus,
    backend: EmbeddingBackend,
    *,
    artifact_id: str,
    embedding: Mapping[str, object],
    document_representation: str,
) -> EmbeddingArtifact:
    """Embed every corpus document once, in doc-id order."""

    corpus_fingerprint = getattr(corpus, "fingerprint", None)
    if not isinstance(corpus_fingerprint, str) or not corpus_fingerprint:
        raise ValueError("embedding artifacts require a fingerprinted Corpus")
    if document_representation != "raw-published-markdown":
        raise ValueError(
            f"unsupported document representation: {document_representation}"
        )
    doc_ids = tuple(sorted((DocId(value) for value in corpus.doc_ids()), key=str))
    dimension = int(embedding["dimension"])
    raw_vectors = tuple(
        backend.embed_documents(tuple(corpus.read(doc_id) for doc_id in doc_ids))
    )
    if len(raw_vectors) != len(doc_ids):
        raise ValueError(
            "document embedding count must match the frozen corpus document count"
        )
    return EmbeddingArtifact(
        artifact_id=artifact_id,
        embedding=json.loads(canonical_config(embedding)),
        document_representation=document_representation,
        corpus_fingerprint=corpus_fingerprint,
        doc_ids=doc_ids,
        vectors=tuple(
            unit_vector(
                vector,
                dimension=dimension,
                location=f"document embedding {doc_id}",
            )
            for doc_id, vector in zip(doc_ids, raw_vectors, strict=True)
        ),
    )


__all__ = [
    "ARTIFACT_SCHEMA",
    "EmbeddingArtifact",
    "EmbeddingBackend",
    "Vector",
    "artifact_fingerprint",
    "build_embedding_artifact",
    "content_checksum",
    "unit_vector",
]
