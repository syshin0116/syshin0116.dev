from __future__ import annotations

from types import SimpleNamespace

import pytest

from agent import tools
from agent.prompts import GUEST_SYSTEM_PROMPT, SYSTEM_PROMPT
from agent.retrieval.protocol import DocId, Hit, Retrieval
from agent.retrieval.wiki import document_kind, wiki_source_footnotes, wiki_source_ids

WIKI_PAGE = """---
title: "RAG"
---

본문[^1] 다시[^2] 또[^3][^4][^5][^1]

## Footnotes

[^1]: content/AI/RAG+Groq.md
[^2]: content/AI/Agent 사용 RAG+Tavily.md#개요
[^3]: [Karpathy, "LLM Wiki" gist](https://gist.github.com/karpathy/x)
[^4]: content/wiki/llm-wiki.md
[^5]: content/AI/unpublished.md
[^6]: content/AI/RAG+Groq.md#다른 절
"""
PUBLISHED = (
    "AI/RAG+Groq.md",
    "AI/Agent 사용 RAG+Tavily.md",
    "wiki/llm-wiki.md",
    "wiki/rag.md",
)


def test_document_kind_uses_the_wiki_folder_only() -> None:
    assert document_kind("wiki/rag.md") == "wiki"
    assert document_kind(DocId("AI/wiki-notes.md")) == "post"
    assert document_kind("Projects/wiki/x.md") == "post"


def test_wiki_footnotes_keep_only_published_source_posts_in_order() -> None:
    footnotes = wiki_source_footnotes(WIKI_PAGE, published=PUBLISHED)

    assert footnotes == (
        ("1", DocId("AI/RAG+Groq.md")),
        ("2", DocId("AI/Agent 사용 RAG+Tavily.md")),
        ("6", DocId("AI/RAG+Groq.md")),
    )
    assert wiki_source_ids(WIKI_PAGE, published=PUBLISHED) == (
        DocId("AI/RAG+Groq.md"),
        DocId("AI/Agent 사용 RAG+Tavily.md"),
    )


class _Runtime:
    def __init__(self) -> None:
        self.entries = tuple(
            SimpleNamespace(
                doc_id=DocId(doc_id),
                title=doc_id.rsplit("/", 1)[-1].removesuffix(".md"),
                published_label="2026-12-21",
                category=doc_id.split("/", 1)[0],
                tags=("rag",),
                description="snippet",
            )
            for doc_id in PUBLISHED
        )
        self._by_id = {entry.doc_id: entry for entry in self.entries}

    def entry(self, doc_id: str):
        return self._by_id[DocId(doc_id)]

    def read(self, doc_id: str) -> str:
        return WIKI_PAGE if doc_id == "wiki/rag.md" else "# post\n\nbody\n"

    def body(self, doc_id: str) -> str:
        return self.read(doc_id).split("---\n", 2)[-1]


def test_search_results_mark_wiki_pages_and_leave_posts_unmarked() -> None:
    runtime = _Runtime()
    retrieval = Retrieval(
        query="rag",
        hits=(
            Hit(doc_id=DocId("wiki/rag.md"), rank=1, score=2.0),
            Hit(doc_id=DocId("AI/RAG+Groq.md"), rank=2, score=1.0),
        ),
    )

    output = tools._format_retrieval(runtime, retrieval, method_id="bm25")

    assert '1. [wiki] [wiki/rag.md] "rag"' in output
    assert '2. [AI/RAG+Groq.md] "RAG+Groq"' in output


def test_read_post_lists_wiki_sources_with_their_post_urls(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(tools, "get_serving_runtime", _Runtime)

    page = tools.read_post.invoke({"path": "wiki/rag.md"})
    header = page.split("---\n", 1)[0]

    assert "Kind: wiki overview" in header
    assert f"[^1][^6] AI/RAG+Groq.md {tools.SITE_BASE_URL}/blog/AI/RAG+Groq" in header
    assert (
        f"[^2] AI/Agent 사용 RAG+Tavily.md "
        f"{tools.SITE_BASE_URL}/blog/AI/Agent%20사용%20RAG+Tavily"
    ) in header
    assert "llm-wiki" not in header
    assert "unpublished" not in header


def test_read_post_header_of_a_source_post_has_no_wiki_block(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(tools, "get_serving_runtime", _Runtime)

    page = tools.read_post.invoke({"path": "AI/RAG+Groq.md"})

    assert "Kind: wiki overview" not in page


@pytest.mark.parametrize("body", ["본문만 있다.\n", "[^1]: https://example.com/a\n"])
def test_read_post_without_source_posts_does_not_point_at_an_empty_list(
    monkeypatch: pytest.MonkeyPatch, body: str
) -> None:
    monkeypatch.setattr(tools, "get_serving_runtime", _Runtime)
    monkeypatch.setattr(_Runtime, "read", lambda self, doc_id: body)

    header = tools.read_post.invoke({"path": "wiki/rag.md"}).split("---\n", 1)[0]

    assert "source posts below" not in header
    assert "cites no source post" in header
    assert f"{tools.SITE_BASE_URL}/blog/wiki/rag" in header


def test_read_post_groups_footnotes_of_the_same_source(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(tools, "get_serving_runtime", _Runtime)

    header = tools.read_post.invoke({"path": "wiki/rag.md"}).split("---\n", 1)[0]

    assert "[^1][^6] AI/RAG+Groq.md " in header
    assert header.count("AI/RAG+Groq.md") == 1


def test_read_post_pages_through_a_wiki_page_with_many_sources(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    posts = [f"AI/{'가' * 30}-{number}.md" for number in range(150)]
    footnotes = "".join(
        f"[^{number}]: content/{post}\n" for number, post in enumerate(posts)
    )
    text = "본문 줄이다.\n" * 800 + footnotes

    class _LargeRuntime(_Runtime):
        def __init__(self) -> None:
            super().__init__()
            self.entries += tuple(SimpleNamespace(doc_id=DocId(p)) for p in posts)

        def read(self, doc_id: str) -> str:
            return text

        def body(self, doc_id: str) -> str:
            return text

    monkeypatch.setattr(tools, "get_serving_runtime", _LargeRuntime)

    offset, seen, pages = 0, "", 0
    while pages < 50:
        page = tools.read_post.invoke({"path": "wiki/rag.md", "offset": offset})
        assert len(page.encode("utf-8")) <= tools.READ_POST_MAX_OUTPUT_BYTES
        header, rest = page.split("---\n", 1)
        assert "more source posts" in header
        chunk, marker, tail = rest.partition(tools.READ_POST_TRUNCATION_MARKER)
        assert chunk
        seen += chunk
        pages += 1
        if not marker:
            break
        offset = int(tail.split("offset=", 1)[1].split(" ", 1)[0])
    assert seen == text


@pytest.mark.parametrize("prompt", [SYSTEM_PROMPT, GUEST_SYSTEM_PROMPT])
def test_system_prompts_allow_citing_a_wiki_page_without_source_posts(
    prompt: str,
) -> None:
    text = " ".join(prompt.split()).lower()

    assert "cite and link the source posts" in text
    assert "wiki page itself" in text
    assert "not the wiki page" not in text
