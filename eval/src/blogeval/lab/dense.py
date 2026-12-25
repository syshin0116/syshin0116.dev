"""Offline dense retrieval with pinned sentence-transformers models.

Each ``DenseMethod`` pins one model snapshot and builds an ``EmbeddingArtifact``;
a ``VectorIndex`` searches it. ``dense-multilingual-e5-small`` is ``dense-e5@exact``
and keeps its original method ID; the Korean candidates are registered as
``<artifact>@exact``.
"""

from __future__ import annotations

import json
import os
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from importlib.metadata import PackageNotFoundError
from importlib.metadata import version as distribution_version
from pathlib import Path
from typing import Protocol

from agent.retrieval.fingerprint import canonical_config, retriever_fingerprint
from agent.retrieval.protocol import Corpus, Hit, Retrieval

from blogeval.lab.embedding_artifact import (
    EmbeddingArtifact,
    EmbeddingBackend,
    Vector,
    artifact_fingerprint,
    build_embedding_artifact,
    unit_vector,
)
from blogeval.lab.vector_index import ExactScanIndex, VectorIndex

# Opt-in directory of saved embedding artifacts. A file is reused only when its
# fingerprint matches, so a sweep's dense and fusion arms embed the corpus once.
ARTIFACT_CACHE_ENV = "BLOGEVAL_EMBEDDING_ARTIFACT_DIR"
DENSE_METHOD_ID = "dense-multilingual-e5-small"
DENSE_ARTIFACT_ID = "dense-e5"
DENSE_IMPLEMENTATION_ID = "blogeval.lab.dense:create@1"
DENSE_MODEL_ID = "intfloat/multilingual-e5-small"
DENSE_MODEL_REVISION = "d1d99a1efae6779390caba937d92c54b5bc70e51"
EXPECTED_RUNTIME_PACKAGE_VERSIONS = {
    "numpy": ("2.5.5",),
    "sentence-transformers": ("6.3.0",),
    "torch": ("2.16.0", "2.16.0+cpu"),
    "transformers": ("5.27.1",),
}
DENSE_CONFIG: dict[str, object] = {
    "algorithm": "exact-cosine-nearest-neighbours",
    "blank_query_policy": "return-no-hits",
    "document_representation": "raw-published-markdown",
    "embedding": {
        "batch_size": 16,
        "device": "cpu",
        "dimension": 384,
        "document_prefix": "passage: ",
        "local_files_only": True,
        "max_sequence_length": 512,
        "model_id": DENSE_MODEL_ID,
        "normalize_embeddings": True,
        "packages": {
            package: list(versions)
            for package, versions in EXPECTED_RUNTIME_PACKAGE_VERSIONS.items()
        },
        "precision": "float32",
        "query_prefix": "query: ",
        "revision": DENSE_MODEL_REVISION,
        "trust_remote_code": False,
    },
    "index": "in-memory-exact-scan",
    "score": "cosine-similarity",
    "tie_break": "doc-id-ascending",
    "vector_validation": "finite-nonzero-l2-normalized",
}


def _candidate_config(
    *,
    model_id: str,
    revision: str,
    query_prefix: str,
    document_prefix: str,
    dimension: int = 1024,
    model_dtype: str | None = None,
) -> dict[str, object]:
    """A long-context candidate on the same exact-scan contract.

    Each value follows the model's own sentence-transformers files at the pinned
    revision: its pooling and Normalize modules, 8192-token maximum length, and the
    prompts its card documents. The batch is smaller than E5's because the
    sequences are up to 16 times longer. ``model_dtype`` is set only for a
    checkpoint whose stored dtype is not float32.
    """

    embedding = json.loads(json.dumps(DENSE_CONFIG["embedding"]))
    embedding.update(
        batch_size=4,
        dimension=dimension,
        document_prefix=document_prefix,
        max_sequence_length=8192,
        model_id=model_id,
        query_prefix=query_prefix,
        revision=revision,
    )
    if model_dtype is not None:
        embedding["model_dtype"] = model_dtype
    return {**json.loads(json.dumps(DENSE_CONFIG)), "embedding": embedding}


@dataclass(frozen=True)
class DenseMethod:
    """One registered dense arm: a pinned model, its artifact, and its identity."""

    method_id: str
    artifact_id: str
    implementation_id: str
    config: Mapping[str, object]

    @property
    def model_id(self) -> str:
        return str(_embedding_config(self.config)["model_id"])

    @property
    def model_revision(self) -> str:
        return str(_embedding_config(self.config)["revision"])


E5_METHOD = DenseMethod(
    method_id=DENSE_METHOD_ID,
    artifact_id=DENSE_ARTIFACT_ID,
    implementation_id=DENSE_IMPLEMENTATION_ID,
    config=DENSE_CONFIG,
)
ARCTIC_KO_METHOD = DenseMethod(
    method_id="dense-arctic-ko@exact",
    artifact_id="dense-arctic-ko",
    implementation_id="blogeval.lab.dense:create_candidate@1",
    config=_candidate_config(
        model_id="dragonkue/snowflake-arctic-embed-l-v2.0-ko",
        revision="55ec6e9358a56d56af759bc8372e970caf8c305f",
        query_prefix="query: ",
        document_prefix="",
    ),
)
KURE_V1_METHOD = DenseMethod(
    method_id="dense-kure-v1@exact",
    artifact_id="dense-kure-v1",
    implementation_id="blogeval.lab.dense:create_candidate@1",
    config=_candidate_config(
        model_id="nlpai-lab/KURE-v1",
        revision="713cb98d202144a8b153da9fe023a4304a7fd097",
        query_prefix="",
        document_prefix="",
    ),
)
BGE_M3_METHOD = DenseMethod(
    method_id="dense-bge-m3@exact",
    artifact_id="dense-bge-m3",
    implementation_id="blogeval.lab.dense:create_candidate@1",
    config=_candidate_config(
        model_id="BAAI/bge-m3",
        revision="5617a9f61b028005a4858fdac845db406aefb181",
        query_prefix="",
        document_prefix="",
    ),
)
KURE_V3_METHOD = DenseMethod(
    method_id="dense-kure-v3@exact",
    artifact_id="dense-kure-v3",
    implementation_id="blogeval.lab.dense:create_candidate@1",
    config=_candidate_config(
        model_id="nlpai-lab/KURE-v3",
        revision="5b0494e801cd5cc21234012df1b83cfdb42b2065",
        query_prefix="query: ",
        document_prefix="passage: ",
        dimension=2048,
        # Stored as bfloat16, which is about seven times slower on an Apple M4 Pro CPU.
        model_dtype="float32",
    ),
)
DENSE_METHODS: tuple[DenseMethod, ...] = (
    E5_METHOD,
    ARCTIC_KO_METHOD,
    KURE_V1_METHOD,
    BGE_M3_METHOD,
    KURE_V3_METHOD,
)
KOREAN_DENSE_CANDIDATES: tuple[DenseMethod, ...] = DENSE_METHODS[1:]


def dense_method_for_config(config: Mapping[str, object]) -> DenseMethod:
    canonical = canonical_config(config)
    for method in DENSE_METHODS:
        if canonical == canonical_config(method.config):
            return method
    raise ValueError("dense config does not match any pinned method")


class DenseModelUnavailableError(RuntimeError):
    """The exact optional model runtime or pinned local snapshot is unavailable."""


class _SentenceTransformerModel(Protocol):
    max_seq_length: int

    def get_embedding_dimension(self) -> int | None: ...

    def encode(self, sentences: Sequence[str], **kwargs: object) -> object: ...


type ModelFactory = Callable[..., _SentenceTransformerModel]


def _embedding_config(config: Mapping[str, object]) -> dict[str, object]:
    value = config.get("embedding")
    if not isinstance(value, dict):
        raise ValueError("dense embedding config must be an object")
    return value


def _load_sentence_transformer_factory() -> ModelFactory:
    for package, expected in sorted(EXPECTED_RUNTIME_PACKAGE_VERSIONS.items()):
        try:
            installed = distribution_version(package)
        except PackageNotFoundError as exc:
            raise DenseModelUnavailableError(
                "dense retrieval requires the optional eval dependency; run "
                "`uv sync --frozen --package syshin0116-dev-eval --extra dense "
                "--all-groups`"
            ) from exc
        if installed not in expected:
            raise DenseModelUnavailableError(
                f"dense retrieval requires {package} in {expected}, found {installed}"
            )
    try:
        from sentence_transformers import SentenceTransformer
    except ImportError as exc:  # pragma: no cover - broken optional installation.
        raise DenseModelUnavailableError(
            "sentence-transformers is installed but cannot be imported"
        ) from exc
    return SentenceTransformer


def _vector_rows(value: object, *, location: str) -> tuple[Vector, ...]:
    tolist = getattr(value, "tolist", None)
    if callable(tolist):
        value = tolist()
    if not isinstance(value, Sequence) or isinstance(value, (str, bytes)):
        raise ValueError(f"{location} must be a sequence of vectors")
    return tuple(value)


class SentenceTransformerBackend:
    """Load only a pinned cached snapshot and apply its documented prompts."""

    def __init__(
        self,
        config: Mapping[str, object] = DENSE_CONFIG,
        *,
        _model_factory: ModelFactory | None = None,
    ) -> None:
        try:
            method = dense_method_for_config(config)
        except ValueError:
            raise ValueError(
                "dense backend config does not match the pinned method"
            ) from None
        embedding = _embedding_config(config)
        factory = _model_factory or _load_sentence_transformer_factory()
        load_options: dict[str, object] = {}
        if "model_dtype" in embedding:
            load_options["model_kwargs"] = {"dtype": str(embedding["model_dtype"])}
        try:
            model = factory(
                str(embedding["model_id"]),
                device=str(embedding["device"]),
                local_files_only=bool(embedding["local_files_only"]),
                revision=str(embedding["revision"]),
                trust_remote_code=bool(embedding["trust_remote_code"]),
                **load_options,
            )
        except Exception as exc:
            raise DenseModelUnavailableError(
                f"the pinned {method.model_id} snapshot is not available in the local "
                f"Hugging Face cache; cache {method.model_id} at revision "
                f"{method.model_revision} before opting into the dense sweep"
            ) from exc
        dimension = model.get_embedding_dimension()
        if dimension != embedding["dimension"]:
            raise DenseModelUnavailableError(
                f"cached {method.model_id} embedding dimension differs from the "
                "pinned method"
            )
        if model.max_seq_length != embedding["max_sequence_length"]:
            raise DenseModelUnavailableError(
                f"cached {method.model_id} maximum sequence length differs from the "
                "pinned method"
            )
        self._model = model
        self._embedding = embedding

    def _encode(self, values: Sequence[str], *, prefix: str) -> tuple[Vector, ...]:
        encoded = self._model.encode(
            [prefix + value for value in values],
            batch_size=int(self._embedding["batch_size"]),
            convert_to_numpy=True,
            normalize_embeddings=bool(self._embedding["normalize_embeddings"]),
            precision=str(self._embedding["precision"]),
            show_progress_bar=False,
        )
        return _vector_rows(encoded, location="sentence-transformers output")

    def embed_documents(self, texts: Sequence[str]) -> tuple[Vector, ...]:
        return self._encode(
            texts,
            prefix=str(self._embedding["document_prefix"]),
        )

    def embed_query(self, text: str) -> Vector:
        rows = self._encode(
            (text,),
            prefix=str(self._embedding["query_prefix"]),
        )
        if len(rows) != 1:
            raise ValueError("query embedding backend must return exactly one vector")
        return rows[0]


SentenceTransformerE5Backend = SentenceTransformerBackend


class DenseRetriever:
    """Build or accept an embedding artifact and rank it through a vector index.

    The default index is the exact cosine scan, which keeps the registered
    ``dense-multilingual-e5-small`` rankings and fingerprint unchanged.
    """

    def __init__(
        self,
        corpus: Corpus,
        *,
        backend: EmbeddingBackend | None = None,
        config: Mapping[str, object] = DENSE_CONFIG,
        artifact: EmbeddingArtifact | None = None,
        index: VectorIndex | None = None,
    ) -> None:
        try:
            method = dense_method_for_config(config)
        except ValueError:
            raise ValueError(
                "dense retriever config does not match the pinned method"
            ) from None
        fingerprint = getattr(corpus, "fingerprint", None)
        if not isinstance(fingerprint, str) or not fingerprint:
            raise ValueError("DenseRetriever requires a fingerprinted Corpus")
        self._corpus = corpus
        self._method = method
        self._config = json.loads(canonical_config(config))
        embedding = _embedding_config(config)
        self._dimension = int(embedding["dimension"])
        self._backend = backend or SentenceTransformerBackend(config)
        document_representation = str(config["document_representation"])
        expected = artifact_fingerprint(
            artifact_id=method.artifact_id,
            embedding=embedding,
            document_representation=document_representation,
            corpus_fingerprint=fingerprint,
        )
        cache_dir = os.environ.get(ARTIFACT_CACHE_ENV)
        cached = (
            Path(cache_dir)
            / f"{method.artifact_id}-{expected.removeprefix('sha256:')[:16]}.json"
            if cache_dir and artifact is None
            else None
        )
        if cached is not None and cached.is_file():
            artifact = EmbeddingArtifact.load(cached, expected_fingerprint=expected)
        if artifact is None:
            artifact = build_embedding_artifact(
                corpus,
                self._backend,
                artifact_id=method.artifact_id,
                embedding=embedding,
                document_representation=document_representation,
            )
            if cached is not None:
                artifact.save(cached)
        if artifact.fingerprint != expected:
            raise ValueError(
                "embedding artifact was built from a different model, chunking "
                "policy, or corpus than this method"
            )
        if artifact.doc_ids != tuple(sorted(corpus.doc_ids(), key=str)):
            raise ValueError("embedding artifact documents differ from the corpus")
        self._artifact = artifact
        self._index = index or ExactScanIndex()
        self._index.load(artifact)
        self._method_id = method.method_id
        if self._index.index_id != ExactScanIndex.index_id:
            # Another index can rank differently, so it is a different method.
            self._method_id = f"{method.artifact_id}@{self._index.index_id}"
            self._config.update(
                algorithm="cosine-nearest-neighbours", index=self._index.index_id
            )

    @property
    def method_id(self) -> str:
        return self._method_id

    @property
    def artifact(self) -> EmbeddingArtifact:
        return self._artifact

    @property
    def identity_config(self) -> dict[str, object]:
        return json.loads(canonical_config(self._config))

    @property
    def fingerprint(self) -> str:
        return retriever_fingerprint(
            method_id=self._method_id,
            implementation_id=self._method.implementation_id,
            config=self._config,
            corpus_fingerprint=self._corpus.fingerprint,
        )

    def retrieve(self, query: str, *, limit: int = 10) -> Retrieval:
        if not isinstance(query, str):
            raise TypeError("query must be a string")
        if isinstance(limit, bool) or not isinstance(limit, int) or limit < 0:
            raise ValueError("limit must be a non-negative integer")
        if limit == 0 or not query.strip() or not self._artifact.doc_ids:
            return Retrieval(query=query)
        query_vector = unit_vector(
            self._backend.embed_query(query),
            dimension=self._dimension,
            location="query embedding",
        )
        return Retrieval(
            query=query,
            hits=tuple(
                Hit(
                    doc_id=doc_id,
                    rank=rank,
                    score=score,
                    metadata={
                        "embedding_model": self._method.model_id,
                        "embedding_revision": self._method.model_revision,
                    },
                )
                for rank, (score, doc_id) in enumerate(
                    self._index.search(query_vector, limit), start=1
                )
            ),
        )


def create(corpus: Corpus, config: Mapping[str, object]) -> DenseRetriever:
    if canonical_config(config) != canonical_config(DENSE_CONFIG):
        raise ValueError("registered dense config does not match implementation")
    return DenseRetriever(corpus, config=config)


def create_candidate(corpus: Corpus, config: Mapping[str, object]) -> DenseRetriever:
    if dense_method_for_config(config) not in KOREAN_DENSE_CANDIDATES:
        raise ValueError("registered dense candidate config does not match a candidate")
    return DenseRetriever(corpus, config=config)


__all__ = [
    "ARCTIC_KO_METHOD",
    "ARTIFACT_CACHE_ENV",
    "BGE_M3_METHOD",
    "DENSE_ARTIFACT_ID",
    "DENSE_CONFIG",
    "DENSE_IMPLEMENTATION_ID",
    "DENSE_METHOD_ID",
    "DENSE_MODEL_ID",
    "DENSE_MODEL_REVISION",
    "DENSE_METHODS",
    "E5_METHOD",
    "KOREAN_DENSE_CANDIDATES",
    "KURE_V1_METHOD",
    "KURE_V3_METHOD",
    "DenseMethod",
    "DenseModelUnavailableError",
    "DenseRetriever",
    "EmbeddingBackend",
    "SentenceTransformerBackend",
    "SentenceTransformerE5Backend",
    "create",
    "create_candidate",
    "dense_method_for_config",
]
