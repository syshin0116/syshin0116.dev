"""Document kinds in the published corpus and the wiki's footnoted sources.

``content/wiki/`` holds curated overview pages; every other published document is a
source post. A wiki page names its evidence in Markdown footnote definitions such as
``[^1]: content/AI/post.md#Heading``. Answers cite those source posts, so serving and
evaluation both need the same mapping from a wiki page to its sources.
"""

from __future__ import annotations

import re
from collections.abc import Iterable
from typing import Literal

from agent.retrieval.protocol import DocId

type DocumentKind = Literal["wiki", "post"]

WIKI_PREFIX = "wiki/"
_FOOTNOTE_DEF_RE = re.compile(r"^\[\^([^\]]+)\]:[ \t]*(.*)$", re.MULTILINE)
_CONTENT_PREFIX = "content/"


def document_kind(doc_id: DocId | str) -> DocumentKind:
    """Return ``"wiki"`` for a curated wiki page and ``"post"`` otherwise."""

    return "wiki" if str(doc_id).startswith(WIKI_PREFIX) else "post"


def wiki_source_footnotes(
    markdown: str,
    *,
    published: Iterable[DocId | str],
) -> tuple[tuple[str, DocId], ...]:
    """Return ``(footnote label, source DocId)`` pairs in footnote order.

    Only footnotes whose target is a published source post are kept. External URLs,
    other wiki pages, and unpublished paths are dropped, as is a repeated label.
    """

    known = {str(doc_id) for doc_id in published}
    found: list[tuple[str, DocId]] = []
    seen_labels: set[str] = set()
    for label, target in _FOOTNOTE_DEF_RE.findall(markdown):
        path = target.strip().split("#", 1)[0].strip()
        if not path.startswith(_CONTENT_PREFIX) or label in seen_labels:
            continue
        candidate = path[len(_CONTENT_PREFIX) :]
        if candidate not in known or document_kind(candidate) == "wiki":
            continue
        seen_labels.add(label)
        found.append((label, DocId(candidate)))
    return tuple(found)


def wiki_source_ids(
    markdown: str,
    *,
    published: Iterable[DocId | str],
) -> tuple[DocId, ...]:
    """Return the unique published source posts a wiki page cites, first use first."""

    ordered: list[DocId] = []
    for _, doc_id in wiki_source_footnotes(markdown, published=published):
        if doc_id not in ordered:
            ordered.append(doc_id)
    return tuple(ordered)


__all__ = [
    "WIKI_PREFIX",
    "DocumentKind",
    "document_kind",
    "wiki_source_footnotes",
    "wiki_source_ids",
]
