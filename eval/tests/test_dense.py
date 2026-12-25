from __future__ import annotations

import dataclasses
import hashlib
import json
import os
import tomllib
from collections.abc import Sequence
from importlib.metadata import PackageNotFoundError
from pathlib import Path

import pytest
from agent.retrieval import registry as agent_registry
from agent.retrieval.corpus import PublishedCorpus
from agent.retrieval.corpus_build import build_index
from agent.retrieval.protocol import DocId, Hit, Retrieval

import blogeval.lab.dense as dense_module
from blogeval.datasets import parse_queryset
from blogeval.jsonio import canonical_json_bytes, json_checksum
from blogeval.lab.dense import (
    DENSE_ARTIFACT_ID,
    DENSE_CONFIG,
    DENSE_METHOD_ID,
    DENSE_MODEL_ID,
    DENSE_MODEL_REVISION,
    DenseModelUnavailableError,
    DenseRetriever,
    SentenceTransformerE5Backend,
)
from blogeval.lab.embedding_artifact import EmbeddingArtifact, artifact_fingerprint
from blogeval.lab.vector_index import ExactScanIndex
from blogeval.methods.rrf import (
    DENSE_RRF_CONFIG,
    DENSE_RRF_IMPLEMENTATION_ID,
    DENSE_RRF_METHOD_ID,
    RRF_METHOD_ID,
    ReciprocalRankFusionRetriever,
)
from blogeval.registry import registry
from blogeval.runner import run_evaluation
from conftest import MemoryCorpus


def _basis(index: int) -> tuple[float, ...]:
    return tuple(1.0 if position == index else 0.0 for position in range(384))


class ScriptedBackend:
    def __init__(
        self,
        document_vectors: Sequence[Sequence[float]],
        query_vectors: dict[str, Sequence[float]],
    ) -> None:
        self.document_vectors = tuple(document_vectors)
        self.query_vectors = query_vectors
        self.document_calls: list[tuple[str, ...]] = []
        self.query_calls: list[str] = []

    def embed_documents(
        self,
        texts: Sequence[str],
    ) -> Sequence[Sequence[float]]:
        self.document_calls.append(tuple(texts))
        return self.document_vectors

    def embed_query(self, text: str) -> Sequence[float]:
        self.query_calls.append(text)
        return self.query_vectors[text]


class FixedRetriever:
    def __init__(self, rankings: dict[str, tuple[str, ...]]) -> None:
        self._rankings = rankings

    def retrieve(self, query: str, *, limit: int = 10) -> Retrieval:
        return Retrieval(
            query=query,
            hits=tuple(
                Hit(doc_id=DocId(doc_id), rank=rank, score=None)
                for rank, doc_id in enumerate(
                    self._rankings.get(query, ())[:limit],
                    start=1,
                )
            ),
        )


def test_dense_retriever_exact_cosine_ranking_is_stable_and_ties_by_doc_id(
    memory_corpus: MemoryCorpus,
) -> None:
    backend = ScriptedBackend(
        (_basis(0), _basis(1), _basis(0)),
        {"도커 컨테이너": _basis(0)},
    )
    retriever = DenseRetriever(memory_corpus, backend=backend)

    first = retriever.retrieve("도커 컨테이너", limit=3)
    second = retriever.retrieve("도커 컨테이너", limit=3)

    assert first.doc_ids() == (
        DocId("AI/alpha.md"),
        DocId("Dev/gamma.md"),
        DocId("AI/beta.md"),
    )
    assert first.as_dict() == second.as_dict()
    assert first.hits[0].score == pytest.approx(1.0)
    assert first.hits[1].score == pytest.approx(1.0)
    assert first.hits[2].score == pytest.approx(0.0)
    assert backend.document_calls == [
        (
            "Alpha Docker container guide",
            "Beta Kubernetes cluster guide",
            "Gamma deployment notes",
        )
    ]
    assert backend.query_calls == ["도커 컨테이너", "도커 컨테이너"]


def test_dense_retriever_l2_normalizes_backend_vectors(
    memory_corpus: MemoryCorpus,
) -> None:
    backend = ScriptedBackend(
        (
            tuple(3.0 * value for value in _basis(0)),
            tuple(9.0 * value for value in _basis(1)),
            tuple(2.0 * value for value in _basis(2)),
        ),
        {"query": tuple(7.0 * value for value in _basis(1))},
    )

    result = DenseRetriever(memory_corpus, backend=backend).retrieve("query", limit=1)

    assert result.doc_ids() == (DocId("AI/beta.md"),)
    assert result.hits[0].score == pytest.approx(1.0)


@pytest.mark.parametrize(
    ("document_vectors", "error"),
    [
        ((_basis(0),), "document embedding count"),
        ((_basis(0)[:-1], _basis(1), _basis(2)), "exactly 384 dimensions"),
        (((0.0,) * 384, _basis(1), _basis(2)), "must be non-zero"),
        (
            (
                (float("inf"),) + (0.0,) * 383,
                _basis(1),
                _basis(2),
            ),
            "only finite numbers",
        ),
    ],
)
def test_dense_retriever_rejects_malformed_document_embeddings(
    memory_corpus: MemoryCorpus,
    document_vectors: Sequence[Sequence[float]],
    error: str,
) -> None:
    backend = ScriptedBackend(document_vectors, {"query": _basis(0)})

    with pytest.raises(ValueError, match=error):
        DenseRetriever(memory_corpus, backend=backend)


def test_dense_retriever_validates_queries_before_embedding(
    memory_corpus: MemoryCorpus,
) -> None:
    backend = ScriptedBackend(
        (_basis(0), _basis(1), _basis(2)),
        {"bad": _basis(0)[:-1]},
    )
    retriever = DenseRetriever(memory_corpus, backend=backend)

    assert retriever.retrieve("   ", limit=3).hits == ()
    assert backend.query_calls == []
    with pytest.raises(ValueError, match="non-negative integer"):
        retriever.retrieve("query", limit=-1)
    with pytest.raises(TypeError, match="query must be a string"):
        retriever.retrieve(123)  # type: ignore[arg-type]
    with pytest.raises(ValueError, match="exactly 384 dimensions"):
        retriever.retrieve("bad")


class RecordingModel:
    max_seq_length = 512

    def __init__(self) -> None:
        self.calls: list[tuple[tuple[str, ...], dict[str, object]]] = []

    def get_embedding_dimension(self) -> int:
        return 384

    def encode(self, sentences: Sequence[str], **kwargs: object) -> object:
        self.calls.append((tuple(sentences), kwargs))
        return [_basis(index % 2) for index, _ in enumerate(sentences)]


def test_e5_backend_locks_revision_offline_mode_prefixes_and_encode_policy() -> None:
    model = RecordingModel()
    factory_calls: list[tuple[str, dict[str, object]]] = []

    def factory(model_id: str, **kwargs: object) -> RecordingModel:
        factory_calls.append((model_id, kwargs))
        return model

    backend = SentenceTransformerE5Backend(_model_factory=factory)

    documents = backend.embed_documents(("문서", "document"))
    query = backend.embed_query("검색어")

    assert len(documents) == 2
    assert query == _basis(0)
    assert factory_calls == [
        (
            DENSE_MODEL_ID,
            {
                "device": "cpu",
                "local_files_only": True,
                "revision": DENSE_MODEL_REVISION,
                "trust_remote_code": False,
            },
        )
    ]
    assert model.calls == [
        (
            ("passage: 문서", "passage: document"),
            {
                "batch_size": 16,
                "convert_to_numpy": True,
                "normalize_embeddings": True,
                "precision": "float32",
                "show_progress_bar": False,
            },
        ),
        (
            ("query: 검색어",),
            {
                "batch_size": 16,
                "convert_to_numpy": True,
                "normalize_embeddings": True,
                "precision": "float32",
                "show_progress_bar": False,
            },
        ),
    ]


def test_e5_backend_fails_closed_when_optional_runtime_is_missing(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def missing_distribution(_: str) -> str:
        raise PackageNotFoundError

    monkeypatch.setattr(dense_module, "distribution_version", missing_distribution)

    with pytest.raises(DenseModelUnavailableError, match="--extra dense"):
        SentenceTransformerE5Backend()


def test_e5_backend_rejects_runtime_version_drift(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    installed = {
        "numpy": "2.5.5",
        "sentence-transformers": "6.3.0",
        "torch": "9.0.0",
        "transformers": "5.27.1",
    }
    monkeypatch.setattr(
        dense_module,
        "distribution_version",
        lambda package: installed[package],
    )

    with pytest.raises(
        DenseModelUnavailableError,
        match=r"requires torch in \('2.16.0', '2.16.0\+cpu'\), found 9.0.0",
    ):
        SentenceTransformerE5Backend()


def test_eval_registry_exposes_dense_and_bm25_dense_rrf_only_to_evaluation(
    memory_corpus: MemoryCorpus,
) -> None:
    dense_registration = registry.retrievable[DENSE_METHOD_ID]
    rrf_registration = registry.retrievable[DENSE_RRF_METHOD_ID]

    assert DENSE_METHOD_ID not in registry.servable
    assert DENSE_RRF_METHOD_ID not in registry.servable
    assert DENSE_METHOD_ID not in agent_registry.retrievable
    assert DENSE_RRF_METHOD_ID not in agent_registry.retrievable
    assert dense_registration.config == DENSE_CONFIG
    assert rrf_registration.config == DENSE_RRF_CONFIG
    assert dense_registration.data_dependencies == (
        "corpus:published-markdown",
        f"model:huggingface/{DENSE_MODEL_ID}@{DENSE_MODEL_REVISION}",
    )
    assert registry.retrievable.fingerprint(
        DENSE_METHOD_ID,
        memory_corpus,
    ).startswith("sha256:")


def test_dense_extra_locks_cpu_only_torch_and_exact_inference_stack() -> None:
    eval_root = Path(__file__).resolve().parents[1]
    workspace_root = eval_root.parent
    pyproject = tomllib.loads(
        (eval_root / "pyproject.toml").read_text(encoding="utf-8")
    )
    lock = tomllib.loads((workspace_root / "uv.lock").read_text(encoding="utf-8"))

    assert pyproject["project"]["optional-dependencies"]["dense"] == [
        "sentence-transformers==6.3.0",
        "torch==2.16.0",
        "transformers==5.27.1",
    ]
    assert pyproject["tool"]["uv"]["sources"]["torch"] == {"index": "pytorch-cpu"}
    assert pyproject["tool"]["uv"]["index"] == [
        {
            "explicit": True,
            "name": "pytorch-cpu",
            "url": "https://download.pytorch.org/whl/cpu",
        }
    ]
    assert DENSE_CONFIG["embedding"]["packages"] == {
        "numpy": ["2.5.5"],
        "sentence-transformers": ["6.3.0"],
        "torch": ["2.16.0", "2.16.0+cpu"],
        "transformers": ["5.27.1"],
    }
    torch_packages = [
        package for package in lock["package"] if package["name"] == "torch"
    ]
    assert torch_packages
    assert all(
        package["source"]["registry"] == "https://download.pytorch.org/whl/cpu"
        for package in torch_packages
    )
    assert not any(
        package["name"] == "triton" or package["name"].startswith(("cuda-", "nvidia-"))
        for package in lock["package"]
    )


def test_rrf_fingerprint_uses_the_selected_fusion_method_identity(
    memory_corpus: MemoryCorpus,
) -> None:
    components = (
        (
            "left",
            "sha256:" + "1" * 64,
            FixedRetriever({"query": ("AI/alpha.md",)}),
        ),
        (
            "right",
            "sha256:" + "2" * 64,
            FixedRetriever({"query": ("AI/beta.md",)}),
        ),
    )
    lexical = ReciprocalRankFusionRetriever(
        corpus=memory_corpus,
        components=components,
        config={
            "candidate_multiplier": 2,
            "components": ["left", "right"],
            "minimum_candidates": 2,
            "rrf_k": 60,
        },
    )
    dense = ReciprocalRankFusionRetriever(
        corpus=memory_corpus,
        components=components,
        config={
            "candidate_multiplier": 2,
            "components": ["left", "right"],
            "minimum_candidates": 2,
            "rrf_k": 60,
        },
        method_id=DENSE_RRF_METHOD_ID,
        implementation_id=DENSE_RRF_IMPLEMENTATION_ID,
    )

    assert lexical.fingerprint != dense.fingerprint
    assert lexical.retrieve("query").doc_ids() == dense.retrieve("query").doc_ids()
    assert RRF_METHOD_ID != DENSE_RRF_METHOD_ID


def _write_post(content: Path, doc_id: str, *, title: str, body: str) -> None:
    path = content / doc_id
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        "\n".join(
            (
                "---",
                f"title: {json.dumps(title, ensure_ascii=False)}",
                "tags: []",
                'description: ""',
                "---",
                body,
                "",
            )
        ),
        encoding="utf-8",
    )


def _build_index(tmp_path: Path) -> PublishedCorpus:
    content = tmp_path / "content"
    _write_post(content, "AI/a-title.md", title="도커", body="컨테이너 안내")
    _write_post(content, "AI/b-body.md", title="본문", body="도커 컨테이너")
    for doc_id, title, body in (
        ("AI/c.md", "파이썬", "테스트"),
        ("AI/d.md", "쿠버네티스", "클러스터"),
        ("AI/e.md", "랭그래프", "에이전트"),
        ("AI/f.md", "검색", "평가"),
    ):
        _write_post(content, doc_id, title=title, body=body)
    corpus_policy = tmp_path / "corpus-policy.toml"
    corpus_policy.write_text(
        "schema_version = 1\nno_frontmatter_allowlist = []\n",
        encoding="utf-8",
    )
    bm25_policy = tmp_path / "bm25-policy.toml"
    bm25_policy.write_text(
        "\n".join(
            (
                "schema_version = 1",
                'policy_id = "dense-harness-test"',
                'seeds = ["도커"]',
                "deny = []",
                "",
            )
        ),
        encoding="utf-8",
    )
    output = tmp_path / "index"
    build_index(
        content_root=content,
        policy_path=corpus_policy,
        bm25_policy_path=bm25_policy,
        output_root=output,
    )
    return PublishedCorpus(output)


def _dataset(corpus: PublishedCorpus):
    value = {
        "corpus": {
            "document_count": len(corpus.doc_ids()),
            "fingerprint": corpus.fingerprint,
            "git_tree_sha": corpus.content_git_tree_sha,
        },
        "dataset_id": "dense-contract-v1",
        "dataset_kind": "known-item",
        "exclusions": [],
        "labels": {
            "review": None,
            "reviewed_qrels_checksum": None,
            "status": "synthetic-only",
        },
        "provenance": {
            "generator": "dense-contract",
            "generator_version": 1,
            "included_occurrence_count": 1,
            "source_artifacts": [],
            "source_occurrence_count": 1,
        },
        "pooling": None,
        "qrels": [
            {
                "evidence": [
                    {
                        "kind": "synthetic-contract",
                        "occurrences": 1,
                        "source_doc_id": "AI/b-body.md",
                        "target": "a-title",
                    }
                ],
                "query": "도커 컨테이너",
                "query_id": "known-docker",
                "relevant_doc_ids": ["AI/a-title.md"],
            }
        ],
        "schema": "blogeval-queryset-v3",
    }
    payload = canonical_json_bytes(value)
    return parse_queryset(value, checksum=json_checksum(payload))


class KeywordBackend:
    def embed_documents(self, texts: Sequence[str]) -> Sequence[Sequence[float]]:
        return tuple(
            _basis(0) if "도커" in text else _basis(index + 1)
            for index, text in enumerate(texts)
        )

    def embed_query(self, text: str) -> Sequence[float]:
        assert text == "도커 컨테이너"
        return _basis(0)


def test_runner_executes_bm25_dense_and_their_registered_rrf_with_fake_embeddings(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    corpus = _build_index(tmp_path)
    monkeypatch.setattr(
        dense_module,
        "SentenceTransformerBackend",
        lambda config: KeywordBackend(),
    )

    run = run_evaluation(
        corpus=corpus,
        dataset=_dataset(corpus),
        content_tree_sha=corpus.content_git_tree_sha,
        method_ids=("bm25", DENSE_METHOD_ID, DENSE_RRF_METHOD_ID),
        cutoffs=(1, 3),
        registry=registry,
    )

    methods = {method.method_id: method for method in run.methods}
    assert set(methods) == {"bm25", DENSE_METHOD_ID, DENSE_RRF_METHOD_ID}
    assert methods[DENSE_METHOD_ID].queries[0].retrieved_doc_ids[0] == "AI/a-title.md"
    assert (
        methods[DENSE_RRF_METHOD_ID].queries[0].retrieved_doc_ids[0] == "AI/a-title.md"
    )
    assert methods[DENSE_METHOD_ID].metrics.as_dict()["metrics"]["hit@1"] == 1.0
    assert (
        methods[DENSE_RRF_METHOD_ID].identity_config["component_fingerprints"][1][
            "method_id"
        ]
        == DENSE_METHOD_ID
    )


@pytest.mark.real_dense
def test_cached_real_multilingual_e5_smoke() -> None:
    if os.environ.get("BLOGEVAL_REAL_DENSE_SMOKE") != "1":
        pytest.skip("set BLOGEVAL_REAL_DENSE_SMOKE=1 for the offline model smoke")
    corpus = MemoryCorpus(
        {
            DocId("AI/docker.md"): "Docker 컨테이너 이미지 빌드와 배포 가이드",
            DocId("AI/kubernetes.md"): "쿠버네티스 클러스터 운영과 파드 스케줄링",
            DocId("Others/recipe.md"): "바나나와 우유를 이용한 아침 스무디 레시피",
        }
    )

    result = DenseRetriever(corpus).retrieve("도커 컨테이너를 배포하는 방법", limit=1)

    assert result.doc_ids() == (DocId("AI/docker.md"),)


# Characterization: rankings, scores and fingerprints captured before dense
# retrieval was split into an embedding artifact and a vector index (BLOG-25).


def _hashed_vector(text: str) -> tuple[float, ...]:
    values: list[float] = []
    block = 0
    while len(values) < 384:
        digest = hashlib.sha256(f"{block}:{text}".encode()).digest()
        values.extend((byte - 127.5) / 127.5 for byte in digest)
        block += 1
    return tuple(values[:384])


class HashedBackend:
    def embed_documents(self, texts: Sequence[str]) -> Sequence[Sequence[float]]:
        return tuple(_hashed_vector(text) for text in texts)

    def embed_query(self, text: str) -> Sequence[float]:
        return _hashed_vector("q" + text[:2])


CHARACTERIZED_DENSE_TOP10 = {
    "도커 컨테이너": (13, 5, 7, 14, 12, 2, 11, 8, 6, 10),
    "랭그래프 에이전트": (9, 6, 13, 4, 12, 7, 3, 14, 10, 1),
    "검색 평가": (3, 5, 11, 4, 8, 0, 10, 6, 14, 1),
}


def test_dense_top10_rankings_scores_and_fingerprint_are_unchanged() -> None:
    corpus = MemoryCorpus(
        {
            DocId(f"AI/doc-{index:02d}.md"): f"문서 {index} 본문 내용 {index * 7 % 5}"
            for index in range(15)
        }
    )
    retriever = DenseRetriever(corpus, backend=HashedBackend())

    results = {
        query: [
            (str(hit.doc_id), hit.score)
            for hit in retriever.retrieve(query, limit=10).hits
        ]
        for query in CHARACTERIZED_DENSE_TOP10
    }

    assert {
        query: tuple(int(doc_id[7:9]) for doc_id, _ in hits)
        for query, hits in results.items()
    } == CHARACTERIZED_DENSE_TOP10
    assert (
        hashlib.sha256(
            json.dumps(results, ensure_ascii=False, sort_keys=True).encode()
        ).hexdigest()
        == "6e2d336b183bae1f363cf3e769c7b68bac5ae2e2053fe85eb5bd83599c125da5"
    )
    assert retriever.fingerprint == (
        "sha256:b2ef8abaaea97a6da6bdeef432e417f43e51e8bd4bb2ae90f0c4887e1eacdfc7"
    )


def test_registered_dense_and_rrf_top10_and_fingerprints_are_unchanged(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    corpus = _build_index(tmp_path)
    monkeypatch.setattr(
        dense_module,
        "SentenceTransformerBackend",
        lambda config: HashedBackend(),
    )
    dense_fingerprint = (
        "sha256:8b96d5d50ed12e62ea0873ea3a53ef86e24862a6c893a3a2c227789322741c0a"
    )
    expected = {
        DENSE_METHOD_ID: {
            "도커 컨테이너": ("b-body", "a-title", "d", "e", "c", "f"),
            "에이전트 평가": ("c", "d", "f", "e", "b-body", "a-title"),
        },
        DENSE_RRF_METHOD_ID: {
            "도커 컨테이너": ("a-title", "b-body", "d", "e", "c", "f"),
            # Kiwi 0.26 reads 랭그래프 as one noun, so e and f tie in BM25 length.
            "에이전트 평가": ("e", "f", "c", "d", "b-body", "a-title"),
        },
    }

    # The RRF fingerprint also hashes the BM25 component, whose index bytes differ
    # by platform, so the RRF identity is pinned through its dense component.
    assert registry.retrievable.fingerprint(DENSE_METHOD_ID, corpus) == (
        dense_fingerprint
    )
    rrf_components = registry.retrievable[DENSE_RRF_METHOD_ID].identity_config(corpus)
    assert {
        "fingerprint": dense_fingerprint,
        "method_id": DENSE_METHOD_ID,
    } in rrf_components["component_fingerprints"]
    for method_id, rankings in expected.items():
        resolved = registry.retrievable.create(method_id, corpus)
        for query, names in rankings.items():
            assert resolved.implementation.retrieve(query, limit=10).doc_ids() == tuple(
                DocId(f"AI/{name}.md") for name in names
            )


def _artifact_inputs(**overrides: object) -> dict[str, object]:
    embedding = json.loads(json.dumps(DENSE_CONFIG["embedding"]))
    values: dict[str, object] = {
        "artifact_id": DENSE_ARTIFACT_ID,
        "embedding": embedding,
        "document_representation": "raw-published-markdown",
        "corpus_fingerprint": "sha256:" + "0" * 64,
    }
    values.update(overrides)
    return values


@pytest.mark.parametrize(
    "overrides",
    [
        {
            "embedding": {
                **DENSE_CONFIG["embedding"],  # type: ignore[dict-item]
                "model_id": "nlpai-lab/KURE-v1",
            }
        },
        {
            "embedding": {
                **DENSE_CONFIG["embedding"],  # type: ignore[dict-item]
                "revision": "0" * 40,
            }
        },
        {"document_representation": "heading-chunks-512"},
        {"corpus_fingerprint": "sha256:" + "1" * 64},
    ],
    ids=["model", "revision", "chunking", "corpus"],
)
def test_artifact_fingerprint_changes_when_any_input_changes(
    overrides: dict[str, object],
) -> None:
    assert artifact_fingerprint(**_artifact_inputs()) != artifact_fingerprint(
        **_artifact_inputs(**overrides)
    )


def test_artifact_round_trips_through_a_file_and_rejects_tampering(
    tmp_path: Path,
    memory_corpus: MemoryCorpus,
) -> None:
    built = DenseRetriever(memory_corpus, backend=HashedBackend()).artifact
    path = tmp_path / "dense-e5.json"
    built.save(path)

    loaded = EmbeddingArtifact.load(path, expected_fingerprint=built.fingerprint)

    assert loaded == built
    tampered = json.loads(path.read_bytes())
    tampered["embedding"]["model_id"] = "nlpai-lab/KURE-v1"
    path.write_text(json.dumps(tampered), encoding="utf-8")
    with pytest.raises(ValueError, match="fingerprint does not match"):
        EmbeddingArtifact.load(path)


@pytest.mark.parametrize("damage", ["swap-vectors", "drop-everything", "drop-one"])
def test_artifact_load_rejects_changed_vectors_or_documents(
    tmp_path: Path,
    memory_corpus: MemoryCorpus,
    damage: str,
) -> None:
    path = tmp_path / "dense-e5.json"
    DenseRetriever(memory_corpus, backend=HashedBackend()).artifact.save(path)
    value = json.loads(path.read_bytes())
    if damage == "swap-vectors":
        value["vectors"][0], value["vectors"][1] = (
            value["vectors"][1],
            value["vectors"][0],
        )
    else:
        keep = 0 if damage == "drop-everything" else 2
        value["doc_ids"] = value["doc_ids"][:keep]
        value["vectors"] = value["vectors"][:keep]
    path.write_text(json.dumps(value), encoding="utf-8")

    with pytest.raises(ValueError, match="content checksum"):
        EmbeddingArtifact.load(path)


@pytest.mark.parametrize(
    ("scale", "message"),
    [(2.0, "L2-normalized"), (0.0, "non-zero"), (float("nan"), "finite")],
)
def test_artifact_built_in_memory_rejects_vectors_that_are_not_unit_length(
    memory_corpus: MemoryCorpus, scale: float, message: str
) -> None:
    built = DenseRetriever(memory_corpus, backend=HashedBackend()).artifact
    scaled = tuple(tuple(value * scale for value in row) for row in built.vectors)

    with pytest.raises(ValueError, match=message):
        dataclasses.replace(built, vectors=scaled)


def test_dense_retriever_rejects_an_artifact_missing_corpus_documents(
    memory_corpus: MemoryCorpus,
) -> None:
    built = DenseRetriever(memory_corpus, backend=HashedBackend()).artifact
    partial = dataclasses.replace(
        built, doc_ids=built.doc_ids[:-1], vectors=built.vectors[:-1]
    )

    assert partial.fingerprint == built.fingerprint
    with pytest.raises(ValueError, match="documents differ"):
        DenseRetriever(memory_corpus, backend=HashedBackend(), artifact=partial)


def test_artifact_with_integer_components_round_trips(tmp_path: Path) -> None:
    artifact = EmbeddingArtifact(
        artifact_id="dense-fixture",
        embedding={"dimension": 2},
        document_representation="whole-document",
        corpus_fingerprint="sha256:" + "0" * 64,
        doc_ids=(DocId("AI/a.md"),),
        vectors=((1, 0),),
    )
    path = tmp_path / "artifact.json"
    artifact.save(path)

    assert EmbeddingArtifact.load(path).vectors == ((1.0, 0.0),)


def test_artifact_save_leaves_the_old_file_when_the_write_fails(
    tmp_path: Path,
    memory_corpus: MemoryCorpus,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    path = tmp_path / "dense-e5.json"
    path.write_text("previous", encoding="utf-8")
    artifact = DenseRetriever(memory_corpus, backend=HashedBackend()).artifact

    def fail(*_: object) -> None:
        raise OSError("disk full")

    monkeypatch.setattr(os, "fsync", fail)
    with pytest.raises(OSError, match="disk full"):
        artifact.save(path)

    assert path.read_text(encoding="utf-8") == "previous"
    assert [item.name for item in tmp_path.iterdir()] == ["dense-e5.json"]


def test_dense_retriever_reuses_a_saved_artifact_without_embedding_documents(
    tmp_path: Path,
    memory_corpus: MemoryCorpus,
) -> None:
    built = DenseRetriever(memory_corpus, backend=HashedBackend())
    path = tmp_path / "dense-e5.json"
    built.artifact.save(path)
    backend = ScriptedBackend((), {"도커": _hashed_vector("q도커")})

    reused = DenseRetriever(
        memory_corpus,
        backend=backend,
        artifact=EmbeddingArtifact.load(path),
    )

    assert backend.document_calls == []
    assert reused.retrieve("도커").as_dict() == built.retrieve("도커").as_dict()


def test_dense_retriever_rejects_an_artifact_from_another_corpus(
    memory_corpus: MemoryCorpus,
) -> None:
    other = MemoryCorpus({DocId("AI/other.md"): "다른 코퍼스"})
    artifact = DenseRetriever(other, backend=HashedBackend()).artifact

    with pytest.raises(ValueError, match="different model, chunking policy, or corpus"):
        DenseRetriever(memory_corpus, backend=HashedBackend(), artifact=artifact)


class ReversedIndex:
    """A stand-in adapter: proves indexes plug in without embedding changes."""

    index_id = "reversed"

    def load(self, artifact: EmbeddingArtifact) -> None:
        self._exact = ExactScanIndex()
        self._exact.load(artifact)

    def search(self, vector, k, filter=None):  # type: ignore[no-untyped-def]
        return tuple(reversed(self._exact.search(vector, 10_000, filter)))[:k]


def test_a_new_vector_index_plugs_in_without_touching_embedding_code(
    memory_corpus: MemoryCorpus,
) -> None:
    exact = DenseRetriever(memory_corpus, backend=HashedBackend())
    swapped = DenseRetriever(
        memory_corpus,
        backend=HashedBackend(),
        artifact=exact.artifact,
        index=ReversedIndex(),
    )

    assert swapped.retrieve("도커").doc_ids() == tuple(
        reversed(exact.retrieve("도커").doc_ids())
    )
    # Another index is another method: it must not share the exact scan's identity.
    assert swapped.method_id == "dense-e5@reversed"
    assert swapped.fingerprint != exact.fingerprint
    assert swapped.identity_config["index"] == "reversed"
    assert exact.identity_config == DENSE_CONFIG


def test_exact_scan_index_applies_the_document_filter(
    memory_corpus: MemoryCorpus,
) -> None:
    index = ExactScanIndex()
    index.load(DenseRetriever(memory_corpus, backend=HashedBackend()).artifact)

    hits = index.search(
        _hashed_vector("q도커"), 10, filter=lambda doc_id: doc_id.startswith("AI/")
    )

    assert {str(doc_id) for _, doc_id in hits} == {"AI/alpha.md", "AI/beta.md"}
