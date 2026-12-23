from __future__ import annotations

import os
from collections.abc import Sequence
from pathlib import Path

import pytest
from agent.retrieval import registry as agent_registry
from agent.retrieval.protocol import DocId

import blogeval.lab.dense as dense_module
from blogeval.lab.dense import (
    ARCTIC_KO_METHOD,
    BGE_M3_METHOD,
    DENSE_CONFIG,
    E5_METHOD,
    KOREAN_DENSE_CANDIDATES,
    KURE_V1_METHOD,
    KURE_V3_METHOD,
    DenseRetriever,
    SentenceTransformerBackend,
    dense_method_for_config,
)
from blogeval.methods.rrf import dense_candidate_rrf_method_id
from blogeval.registry import registry
from blogeval.runner import run_evaluation
from conftest import MemoryCorpus
from test_dense import _build_index, _dataset


def _basis(index: int, dimension: int = 1024) -> tuple[float, ...]:
    return tuple(1.0 if position == index else 0.0 for position in range(dimension))


class LongContextModel:
    max_seq_length = 8192

    def __init__(self, dimension: int = 1024) -> None:
        self.dimension = dimension
        self.calls: list[tuple[tuple[str, ...], dict[str, object]]] = []

    def get_embedding_dimension(self) -> int:
        return self.dimension

    def encode(self, sentences: Sequence[str], **kwargs: object) -> object:
        self.calls.append((tuple(sentences), kwargs))
        return [_basis(index % 2) for index, _ in enumerate(sentences)]


class KeywordBackend:
    def __init__(self, config=KURE_V1_METHOD.config) -> None:
        self.dimension = config["embedding"]["dimension"]

    def embed_documents(self, texts: Sequence[str]) -> Sequence[Sequence[float]]:
        return tuple(
            _basis(0 if "도커" in text else index + 1, self.dimension)
            for index, text in enumerate(texts)
        )

    def embed_query(self, text: str) -> Sequence[float]:
        return _basis(0, self.dimension)


@pytest.mark.parametrize(
    ("method", "model_id", "revision", "prefixes", "dimension", "model_dtype"),
    [
        (
            ARCTIC_KO_METHOD,
            "dragonkue/snowflake-arctic-embed-l-v2.0-ko",
            "55ec6e9358a56d56af759bc8372e970caf8c305f",
            ("query: ", ""),
            1024,
            None,
        ),
        (
            KURE_V1_METHOD,
            "nlpai-lab/KURE-v1",
            "713cb98d202144a8b153da9fe023a4304a7fd097",
            ("", ""),
            1024,
            None,
        ),
        (
            BGE_M3_METHOD,
            "BAAI/bge-m3",
            "5617a9f61b028005a4858fdac845db406aefb181",
            ("", ""),
            1024,
            None,
        ),
        (
            KURE_V3_METHOD,
            "nlpai-lab/KURE-v3",
            "5b0494e801cd5cc21234012df1b83cfdb42b2065",
            ("query: ", "passage: "),
            2048,
            "float32",
        ),
    ],
)
def test_candidate_pins_its_model_card_settings(
    method,
    model_id: str,
    revision: str,
    prefixes: tuple[str, str],
    dimension: int,
    model_dtype: str | None,
) -> None:
    embedding = method.config["embedding"]

    assert method.method_id == f"{method.artifact_id}@exact"
    assert (method.model_id, method.model_revision) == (model_id, revision)
    assert (embedding["query_prefix"], embedding["document_prefix"]) == prefixes
    assert embedding["dimension"] == dimension
    assert embedding.get("model_dtype") == model_dtype
    assert embedding["max_sequence_length"] == 8192
    assert embedding["normalize_embeddings"] is True
    assert embedding["local_files_only"] is True
    assert embedding["packages"] == DENSE_CONFIG["embedding"]["packages"]
    assert dense_method_for_config(method.config) is method


def test_backend_applies_the_arctic_query_prompt_only_to_queries() -> None:
    model = LongContextModel()
    loaded: list[tuple[str, dict[str, object]]] = []

    def factory(model_id: str, **kwargs: object) -> LongContextModel:
        loaded.append((model_id, kwargs))
        return model

    backend = SentenceTransformerBackend(
        ARCTIC_KO_METHOD.config, _model_factory=factory
    )
    backend.embed_documents(("문서",))
    backend.embed_query("검색어")

    assert loaded == [
        (
            ARCTIC_KO_METHOD.model_id,
            {
                "device": "cpu",
                "local_files_only": True,
                "revision": ARCTIC_KO_METHOD.model_revision,
                "trust_remote_code": False,
            },
        )
    ]
    assert [call[0] for call in model.calls] == [("문서",), ("query: 검색어",)]
    assert model.calls[0][1]["batch_size"] == 4


def test_backend_loads_kure_v3_as_float32_with_both_prompts() -> None:
    model = LongContextModel(dimension=2048)
    loaded: list[dict[str, object]] = []

    def factory(_: str, **kwargs: object) -> LongContextModel:
        loaded.append(kwargs)
        return model

    backend = SentenceTransformerBackend(KURE_V3_METHOD.config, _model_factory=factory)
    backend.embed_documents(("문서",))
    backend.embed_query("검색어")

    assert loaded[0]["model_kwargs"] == {"dtype": "float32"}
    assert [call[0] for call in model.calls] == [
        ("passage: 문서",),
        ("query: 검색어",),
    ]


def test_backend_rejects_a_snapshot_with_another_maximum_length() -> None:
    model = LongContextModel()
    model.max_seq_length = 512

    with pytest.raises(dense_module.DenseModelUnavailableError, match="KURE-v1"):
        SentenceTransformerBackend(
            KURE_V1_METHOD.config, _model_factory=lambda *_, **__: model
        )


def test_unknown_dense_config_is_rejected(memory_corpus: MemoryCorpus) -> None:
    config = {**ARCTIC_KO_METHOD.config, "score": "dot-product"}

    with pytest.raises(ValueError, match="pinned method"):
        DenseRetriever(memory_corpus, backend=KeywordBackend(), config=config)


def test_each_candidate_has_its_own_artifact_and_fingerprint(
    memory_corpus: MemoryCorpus,
) -> None:
    retrievers = [
        DenseRetriever(
            memory_corpus,
            backend=KeywordBackend(method.config),
            config=method.config,
        )
        for method in KOREAN_DENSE_CANDIDATES
    ]

    assert [r.artifact.artifact_id for r in retrievers] == [
        "dense-arctic-ko",
        "dense-kure-v1",
        "dense-bge-m3",
        "dense-kure-v3",
    ]
    assert len({r.fingerprint for r in retrievers}) == 4
    with pytest.raises(ValueError, match="different model"):
        DenseRetriever(
            memory_corpus,
            backend=KeywordBackend(),
            config=KURE_V1_METHOD.config,
            artifact=retrievers[0].artifact,
        )


class CountingBackend(KeywordBackend):
    def __init__(self) -> None:
        super().__init__()
        self.document_batches = 0

    def embed_documents(self, texts: Sequence[str]) -> Sequence[Sequence[float]]:
        self.document_batches += 1
        return super().embed_documents(texts)


def test_artifact_cache_dir_embeds_the_corpus_once_per_fingerprint(
    memory_corpus: MemoryCorpus,
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv(dense_module.ARTIFACT_CACHE_ENV, str(tmp_path))
    backend = CountingBackend()

    first = DenseRetriever(memory_corpus, backend=backend, config=KURE_V1_METHOD.config)
    second = DenseRetriever(
        memory_corpus, backend=backend, config=KURE_V1_METHOD.config
    )
    DenseRetriever(memory_corpus, backend=backend, config=BGE_M3_METHOD.config)

    assert backend.document_batches == 2
    assert second.artifact == first.artifact
    assert sorted(path.name.split("-")[1] for path in tmp_path.iterdir()) == [
        "bge",
        "kure",
    ]


def test_candidates_and_their_rrf_are_evaluation_only() -> None:
    for method in KOREAN_DENSE_CANDIDATES:
        fusion = dense_candidate_rrf_method_id(method.method_id)
        for method_id in (method.method_id, fusion):
            assert method_id in registry.retrievable
            assert method_id not in registry.servable
            assert method_id not in agent_registry.retrievable
        assert registry.retrievable[fusion].config["components"] == [
            "bm25",
            method.method_id,
        ]
        assert registry.retrievable[method.method_id].data_dependencies[-1] == (
            f"model:huggingface/{method.model_id}@{method.model_revision}"
        )
    assert E5_METHOD not in KOREAN_DENSE_CANDIDATES


def test_runner_sweeps_candidates_and_their_rrf_with_fake_embeddings(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    corpus = _build_index(tmp_path)
    monkeypatch.setattr(dense_module, "SentenceTransformerBackend", KeywordBackend)
    method_ids = tuple(
        sorted(
            method_id
            for method in KOREAN_DENSE_CANDIDATES
            for method_id in (
                method.method_id,
                dense_candidate_rrf_method_id(method.method_id),
            )
        )
    )

    run = run_evaluation(
        corpus=corpus,
        dataset=_dataset(corpus),
        content_tree_sha=corpus.content_git_tree_sha,
        method_ids=method_ids,
        cutoffs=(1, 3),
        registry=registry,
    )

    methods = {method.method_id: method for method in run.methods}
    assert set(methods) == set(method_ids)
    for method_id in method_ids:
        assert methods[method_id].queries[0].retrieved_doc_ids[0] == "AI/a-title.md"


class MissesTheAnswerBackend(KeywordBackend):
    def embed_query(self, text: str) -> Sequence[float]:
        return _basis(4, self.dimension)


def test_candidate_fusion_keeps_the_bm25_contribution(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    corpus = _build_index(tmp_path)
    monkeypatch.setattr(
        dense_module, "SentenceTransformerBackend", MissesTheAnswerBackend
    )
    for method in KOREAN_DENSE_CANDIDATES:
        ids = {
            name: registry.retrievable.create(name, corpus)
            .retrieve("도커 컨테이너", limit=3)
            .doc_ids()
            for name in (
                method.method_id,
                dense_candidate_rrf_method_id(method.method_id),
            )
        }
        assert ids[method.method_id][0] == "AI/d.md"
        # Only BM25 knows the answer here, so a fusion without it would fail.
        assert ids[dense_candidate_rrf_method_id(method.method_id)][0] == (
            "AI/a-title.md"
        )


@pytest.mark.real_dense
@pytest.mark.parametrize("method", KOREAN_DENSE_CANDIDATES, ids=lambda m: m.artifact_id)
def test_cached_real_candidate_smoke(method) -> None:
    if os.environ.get("BLOGEVAL_REAL_DENSE_SMOKE") != "1":
        pytest.skip("set BLOGEVAL_REAL_DENSE_SMOKE=1 for the offline model smoke")
    corpus = MemoryCorpus(
        {
            DocId("AI/docker.md"): "Docker 컨테이너 이미지 빌드와 배포 가이드",
            DocId("AI/kubernetes.md"): "쿠버네티스 클러스터 운영과 파드 스케줄링",
            DocId("Others/recipe.md"): "바나나와 우유를 이용한 아침 스무디 레시피",
        }
    )

    result = DenseRetriever(corpus, config=method.config).retrieve(
        "도커 컨테이너를 배포하는 방법", limit=1
    )

    assert result.doc_ids() == (DocId("AI/docker.md"),)
